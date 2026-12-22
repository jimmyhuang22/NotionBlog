import base64
import importlib.util
import json
from pathlib import Path
import re
import shutil
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch


spec = importlib.util.spec_from_file_location(
    "retire_releases", Path(__file__).resolve().parents[1] / "scripts/self-hosted/retire-releases.py"
)
worker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(worker)


class ReleaseRetirementTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name).resolve()
        self.root = self.home / "releases"
        self.deploy = self.home / "deploy"
        self.units = self.home / "units"
        self.archive = self.home / "archive"
        for path in (self.root, self.deploy, self.units, self.archive):
            path.mkdir()
        self.live, self.fallback, self.old = [self.make_release(char, index)
                                             for index, char in enumerate("abc", 1)]
        self.preview = self.root / "preview"
        self.preview.mkdir()
        self.settings = self.home / "profile.json"
        self.settings.write_text("{}")
        self.launch = f"/bin/sh scripts/self-hosted/start.mjs --config {self.settings} --hostname 127.0.0.1 --port 3101"
        self.base = self.units / "live.service"
        self.base.write_text(f"[Service]\nWorkingDirectory={self.fallback}\nExecStart={self.launch}\n")
        (self.units / "preview.service").write_text(f"[Service]\nWorkingDirectory={self.preview}\n")
        before = self.deploy / ("temp-" + "a" * 12) / "sg-switch"
        self.pending = before / "retirement-in-progress.json"
        self.output = before / "retirement.json"
        saved = f"[Service]\nWorkingDirectory={self.fallback}\n"
        (before / "rollback.json").write_text(json.dumps(
            {"commit": "b" * 40, "release": str(self.fallback), "drop": base64.b64encode(saved.encode()).decode()}
        ))
        self.backups = [self.home / name for name in ("backup-one", "backup-two")]
        for path in self.backups:
            path.write_text(path.name)
        for name in ("release.lock", "backup.lock"):
            (self.home / name).touch()
        self.request = {
            "releaseRoot": str(self.root), "deploymentRoot": str(self.deploy), "commit": "a" * 40,
            "rollback": "b" * 40, "buildId": "build-a", "productionUnit": "live.service",
            "previewUnit": "preview.service", "protectedBackups": list(map(str, self.backups)),
            "releaseLock": str(self.home / "release.lock"), "backupLock": str(self.home / "backup.lock"),
            "unitArchiveRoot": str(self.archive), "configRoots": [],
            "healthUrls": ["live", "preview"], "healthStatuses": ["204", "403"], "inspect": False,
        }
        self.fail_health_after_move = False
        for context in (patch.object(worker, "run", side_effect=self.command),
                        patch.object(worker, "verify_running_paths"),
                        patch.object(worker, "validate_fallback")):
            context.start()
            self.addCleanup(context.stop)

    def make_release(self, suffix, index):
        short = suffix * 12
        path = self.root / ("production-" + short)
        (path / ".next").mkdir(parents=True)
        (path / "scripts/self-hosted").mkdir(parents=True)
        (path / "scripts/self-hosted/start.mjs").touch()
        (path / "RELEASE_COMMIT").write_text(suffix * 40)
        (path / ".next/BUILD_ID").write_text("build-" + suffix)
        receipt = self.deploy / ("temp-" + short) / "sg-switch" / "result.json"
        receipt.parent.mkdir(parents=True)
        receipt.write_text(json.dumps({
            "status": "PASS", "finishedAt": 4 - index, "commit": suffix * 40,
            "data": {"release": str(path), "buildId": "build-" + suffix, "previousCommit": "b" * 40},
        }))
        return path

    def command(self, *args):
        if args[0] == "systemctl":
            unit = args[2]
            path = self.live if unit == "live.service" else self.preview
            return (f"ActiveState=active\nMainPID=42\nWorkingDirectory={path}\n"
                    f"ExecStart=stable\nFragmentPath={self.units / unit}\nDropInPaths=\nUser=website")
        if args[:2] == ("systemd-analyze", "unit-paths"):
            return str(self.units)
        if args[0] == "findmnt":
            return "/"
        if args[0] == "curl":
            if self.fail_health_after_move and not self.old.exists():
                return "500"
            return "204" if args[-1] == "live" else "403"
        if args[0] == "rm":
            self.assertEqual(args[1:4], ("-rf", "--one-file-system", "--"))
            path = Path(args[-1])
            self.assertEqual(path.parent, self.root)
            self.assertTrue(path.name.startswith(".retired-"))
            shutil.rmtree(path)
            return ""
        self.fail(f"Unexpected command: {args[0]}")

    def test_inspection_then_cleanup_and_idempotent_report(self):
        self.assertEqual(worker.retire({**self.request, "inspect": True})["candidates"], [self.old.name])
        self.assertTrue(self.old.exists())
        self.assertFalse(self.pending.exists())
        with patch.object(worker.shutil, "disk_usage", side_effect=[
            SimpleNamespace(free=4000), SimpleNamespace(free=5000)
        ]):
            result = worker.retire(self.request)
        self.assertEqual(result["removed"], [self.old.name])
        self.assertEqual(result["releasedBytes"], 1000)
        self.assertEqual(set(self.root.iterdir()), {self.live, self.fallback, self.preview})
        self.assertTrue(all(p.read_text() == p.name for p in self.backups))
        self.assertEqual(worker.retire(self.request), result)

    def check_retry(self, char):
        commit = char * 40
        normal = self.deploy / ("temp-" + commit[:12]) / "sg-switch"
        retry = normal.with_name("sg-switch-island")
        normal.rename(retry)
        normal.mkdir()
        (normal / "result.json").write_text('{"status":"FAILED"}')
        result = retry / "result.json"
        receipt = json.loads(result.read_text())
        result.write_text(json.dumps({**receipt, "requestHash": "e" * 64}))
        job = retry / "request.json"
        job.write_text(json.dumps({"commit": commit, "_requestHash": "e" * 64}))
        inspect = {**self.request, "inspect": True}
        with patch.object(worker, "ISLAND_COMMIT", commit):
            self.assertEqual(worker.retire(inspect)["candidates"], [self.old.name])
            job.write_text(json.dumps({"commit": commit, "_requestHash": "f" * 64}))
            with self.assertRaisesRegex(worker.RetirementBlocked, "request mismatch"):
                worker.retire(self.request)
            self.assertTrue(self.old.exists())

    def test_retry_as_live(self):
        self.check_retry("a")

    def test_retry_as_fallback(self):
        self.check_retry("b")

    def test_retry_as_candidate(self):
        self.check_retry("c")

    def test_same_prefix_does_not_select_retry(self):
        commit = worker.ISLAND_COMMIT[:12] + "f" * 28
        normal = self.deploy / ("temp-" + commit[:12]) / "sg-switch"
        normal.mkdir(parents=True)
        (normal / "result.json").write_text("{}")
        self.assertEqual(worker.switch_receipt(self.deploy, commit)[0], normal)

    def test_unknown_systemd_reference_blocks_before_removal(self):
        (self.units / "another.service").write_text(f"WorkingDirectory={self.old}\n")
        with self.assertRaisesRegex(worker.RetirementBlocked, "Configuration references retired release"):
            worker.retire(self.request)
        self.assertTrue(self.old.is_dir())
        self.assertFalse(self.pending.exists())

    def test_staged_directory_blocks_before_removal(self):
        (self.deploy / ("temp-" + "c" * 12) / "sg-switch/result.json").unlink()
        with self.assertRaisesRegex(worker.RetirementBlocked, "Missing or indirect release receipt"):
            worker.retire(self.request)
        self.assertTrue(self.old.is_dir())

    def test_nonliteral_unit_reference_blocks(self):
        (self.units / "another.service").write_text(f"WorkingDirectory={self.root}/%i\n")
        with self.assertRaisesRegex(worker.RetirementBlocked, "Nonliteral systemd release reference"):
            worker.retire(self.request)
        self.assertTrue(self.old.is_dir())

    def test_failed_health_restores_directory(self):
        self.fail_health_after_move = True
        with self.assertRaisesRegex(worker.RetirementBlocked, "Site health changed"):
            worker.retire(self.request)
        self.assertTrue(self.old.is_dir())
        self.assertFalse(self.pending.exists())
        self.assertFalse(self.output.exists())

    def test_only_known_base_working_directory_can_be_rewritten(self):
        configured = self.base.read_text().replace(str(self.fallback), str(self.old))
        pattern = re.compile(re.escape(str(self.old)))
        arguments = self.launch.split()
        updated = worker.updated_fallback_unit(configured, self.fallback, arguments, pattern)
        self.assertEqual(updated, self.base.read_text())
        with self.assertRaisesRegex(worker.RetirementBlocked, "unexpected production unit directive"):
            worker.updated_fallback_unit(configured + f"ReadWritePaths={self.old}\n",
                                         self.fallback, arguments, pattern)


if __name__ == "__main__":
    unittest.main()
