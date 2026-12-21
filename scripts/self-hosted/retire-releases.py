"""Retire previously deployed self-hosted builds after release acceptance."""

import base64
import fcntl
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import stat
import subprocess
import tempfile


UNIT_ROOT = Path("/etc/systemd/system")


class RetirementBlocked(RuntimeError):
    pass


def require(condition, reason):
    if not condition:
        raise RetirementBlocked(reason)


def run(*args):
    result = subprocess.run(args, check=True, capture_output=True, text=True, timeout=90)
    return result.stdout.strip()


def read_json(path):
    require(path.is_file() and path.resolve() == path, f"Missing or indirect release receipt: {path}")
    return json.loads(path.read_text())


# Release #610 retried its failed switch in a separate job directory.
ISLAND_COMMIT = "24655499283256bf53539d25e4f1e1625cbf73b8"


def switch_receipt(deployment, commit):
    retry = commit == ISLAND_COMMIT
    directory = deployment / ("temp-" + commit[:12]) / ("sg-switch-island" if retry else "sg-switch")
    receipt = read_json(directory / "result.json")
    if retry:
        job = read_json(directory / "request.json")
        require(job.get("commit") == commit and receipt.get("commit") == commit
                and re.fullmatch(r"[0-9a-f]{64}", job.get("_requestHash") or "")
                and job["_requestHash"] == receipt.get("requestHash"),
                "Release #610 switch request mismatch")
    return directory, receipt


def atomic_write(path, content, mode=0o600):
    fd, name = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}-")
    staged = Path(name)
    try:
        with os.fdopen(fd, "w") as stream:
            os.fchmod(stream.fileno(), mode)
            stream.write(content)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(staged, path)
    finally:
        staged.unlink(missing_ok=True)


def service_state(unit):
    fields = ("ActiveState", "MainPID", "WorkingDirectory", "ExecStart", "FragmentPath", "DropInPaths", "User")
    values = dict(line.split("=", 1) for line in run(
        "systemctl", "show", unit, *(f"--property={key}" for key in fields)
    ).splitlines())
    # systemd can discard execution statistics when its definitions reload.
    values["ExecStart"] = values["ExecStart"].split(" ; start_time=", 1)[0]
    require(values["ActiveState"] == "active" and int(values["MainPID"]) > 0, f"Inactive service: {unit}")
    return values


def fingerprint(paths):
    result = []
    for path in paths:
        require(path.is_file() and path.resolve() == path, f"Missing protected file: {path.name}")
        info = path.stat()
        result.append((info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns))
    return result


def retire(request):
    with Path(request["releaseLock"]).open("rb") as release_lock, Path(request["backupLock"]).open("rb") as backup_lock:
        fcntl.flock(release_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        fcntl.flock(backup_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return retire_locked(request)


def retire_locked(request):
    root = Path(request["releaseRoot"])
    deployment = Path(request["deploymentRoot"])
    require(root.is_dir() and root.resolve() == root and root != Path("/"), "Unexpected release root")
    live_commit, fallback_commit = request["commit"], request["rollback"]
    for commit in (live_commit, fallback_commit):
        require(re.fullmatch(r"[0-9a-f]{40}", commit), "Expected a full release commit")
    require(live_commit != fallback_commit, "Live and fallback commits are identical")
    live, fallback = (root / ("production-" + commit[:12]) for commit in (live_commit, fallback_commit))
    live_state = service_state(request["productionUnit"])
    preview_state = service_state(request["previewUnit"])
    preview = Path(preview_state["WorkingDirectory"])
    require(live_state["WorkingDirectory"] == str(live), "Accepted production release is no longer active")
    require(preview.parent == root and preview not in (live, fallback), "Preview release is unclear")
    protected = [Path(p) for p in request["protectedBackups"]]
    require(len(set(protected)) == 2 and all(not p.is_relative_to(root) for p in protected),
            "Unexpected historical backup scope")
    backup_state = fingerprint(protected)
    for path in (live, fallback, preview):
        require(path.is_dir() and path.resolve() == path and path.stat().st_dev == root.stat().st_dev,
                f"Missing or indirect retained release: {path.name}")
    require((live / "RELEASE_COMMIT").read_text().strip() == live_commit, "Production commit mismatch")
    require((live / ".next/BUILD_ID").read_text().strip() == request["buildId"], "Accepted build changed")
    require((fallback / "RELEASE_COMMIT").read_text().strip() == fallback_commit, "Rollback commit mismatch")

    switch, current_receipt = switch_receipt(deployment, live_commit)
    saved = read_json(switch / "rollback.json")
    require(current_receipt["status"] == "PASS" and current_receipt["commit"] == live_commit
            and current_receipt["data"]["buildId"] == request["buildId"], "Release switch receipt mismatch")
    require(saved["release"] == str(fallback) and saved["commit"] == fallback_commit
            and current_receipt["data"]["previousCommit"] == fallback_commit, "Rollback receipt mismatch")
    fallback_build = (fallback / ".next/BUILD_ID").read_text().strip()
    require(bool(fallback_build), "Rollback build ID is missing")
    _, fallback_receipt = switch_receipt(deployment, fallback_commit)
    require(fallback_receipt["status"] == "PASS" and fallback_receipt["commit"] == fallback_commit
            and fallback_receipt["data"]["release"] == str(fallback)
            and fallback_receipt["data"]["buildId"] == fallback_build
            and fallback_receipt["finishedAt"] < current_receipt["finishedAt"], "Rollback was not proven deployed")

    pending = switch / "retirement-in-progress.json"
    output = switch / "retirement.json"
    require(not pending.exists() and not pending.is_symlink() and not list(root.glob(".retired-*")),
            "An earlier retirement is incomplete")
    candidates = []
    for path in sorted(root.glob("production-*")):
        if path in (live, fallback, preview):
            continue
        require(path.is_dir() and path.resolve() == path and path.stat().st_dev == root.stat().st_dev,
                f"Unexpected candidate: {path.name}")
        commit = (path / "RELEASE_COMMIT").read_text().strip()
        require(re.fullmatch(r"[0-9a-f]{40}", commit) and path.name == "production-" + commit[:12],
                f"Unknown release identity: {path.name}")
        _, old = switch_receipt(deployment, commit)
        require(old["status"] == "PASS" and old["commit"] == commit and old["data"]["release"] == str(path)
                and old["finishedAt"] < fallback_receipt["finishedAt"],
                f"Candidate may be staged or newer than rollback: {path.name}")
        candidates.append(path)

    fragment = Path(live_state["FragmentPath"])
    original = fragment.read_text()
    arguments = rollback_arguments(original, fallback, saved)
    validate_fallback(fallback, arguments, live_state["User"])
    urls = request["healthUrls"]
    before_health = [run("curl", "-sS", "--max-time", "5", "-o", "/dev/null", "-w", "%{http_code}", url)
                     for url in urls]
    require(before_health == request["healthStatuses"], "Site health changed before cleanup")
    free = shutil.disk_usage(root).free
    report = {"status": "INSPECTED" if request["inspect"] else "PASS",
              "kept": [p.name for p in (live, preview, fallback)], "candidates": [p.name for p in candidates],
              "removed": [], "releasedBytes": 0, "releasedGiB": 0, "freeBytesBefore": free, "freeBytesAfter": free}
    if not candidates:
        if not request["inspect"] and output.exists():
            previous = read_json(output)
            require(previous["kept"] == report["kept"] and previous["status"] == "PASS",
                    "Prior retirement receipt does not match")
            return previous
        return report

    require(not output.exists() and not output.is_symlink(), "Release inventory changed since a completed cleanup")
    pattern = re.compile("(?:" + "|".join(re.escape(str(p)) for p in candidates) + r")(?![0-9a-f])")
    fragment_change = updated_fallback_unit(original, fallback, arguments, pattern)
    if fragment_change != original:
        require(saved.get("drop") and fragment.parent == UNIT_ROOT and fragment.name == request["productionUnit"]
                and fragment.resolve() == fragment and fragment.stat().st_uid == 0,
                "Unexpected systemd fragment that references a retired release")
    loaded_files = [Path(p) for state in (live_state, preview_state)
                    for p in [state["FragmentPath"], *state["DropInPaths"].split()]]
    verify_references(root, pattern, loaded_files, request["configRoots"], (live, preview, fallback),
                      fragment if fragment_change != original else None)
    if request["inspect"]:
        return report

    return remove_candidates(root, candidates, fragment, original, fragment_change, pending, output,
                             report, protected, backup_state, request, live_state, preview_state,
                             lambda: verify_references(root, pattern, loaded_files, request["configRoots"],
                                                       (live, preview, fallback), None))


def rollback_arguments(original, fallback, saved):
    previous = saved.get("drop")
    drop = base64.b64decode(previous, validate=True).decode().splitlines() if previous is not None else []
    if drop:
        require(drop[:2] == ["[Service]", f"WorkingDirectory={fallback}"], "Unknown rollback drop-in structure")
    if len(drop) > 2:
        require(len(drop) == 4 and drop[2] == "ExecStart=" and drop[3].startswith("ExecStart="),
                "Unknown rollback launch command")
        launch = [drop[3]]
    else:
        launch = [line for line in original.splitlines() if line.startswith("ExecStart=")]
    require(len(launch) == 1, "Expected one rollback launch directive")
    arguments = shlex.split(launch[0].split("=", 1)[1])
    script = "scripts/self-hosted/start.mjs"
    require(len(arguments) == 8 and arguments[1] in (script, str(fallback / script))
            and set(arguments[2::2]) == {"--config", "--hostname", "--port"}
            and all(re.fullmatch(r"[A-Za-z0-9/._-]+", a) for a in arguments)
            and Path(arguments[0]).is_file() and Path(arguments[arguments.index("--config") + 1]).is_file()
            and (fallback / script).is_file(), "Invalid rollback launch dependencies")
    arguments[1] = script
    return arguments


def validate_fallback(fallback, arguments, user):
    profile = arguments[arguments.index("--config") + 1]
    require(bool(user), "Unknown production service identity")
    check = ('const p=require("./scripts/self-hosted/profile.cjs");'
             'p.verifyBuild(process.cwd(),true);p.readProfile(process.argv[1],false)')
    result = subprocess.run(("runuser", "-u", user, "--", arguments[0], "-e", check, profile),
                            cwd=fallback, capture_output=True, timeout=45)
    require(result.returncode == 0, "Rollback runtime could not verify build and launch profile")


def updated_fallback_unit(original, fallback, arguments, pattern):
    lines = original.splitlines(keepends=True)
    referenced = [i for i, line in enumerate(lines) if pattern.search(line)]
    if not referenced:
        return original
    require(len(referenced) == 1 and lines[referenced[0]].startswith("WorkingDirectory=")
            and len([line for line in lines if line.startswith("WorkingDirectory=")]) == 1,
            "An unexpected production unit directive references a retired release")
    lines[referenced[0]] = f"WorkingDirectory={fallback}\n"
    launch = [i for i, line in enumerate(lines) if line.startswith("ExecStart=")]
    require(len(launch) == 1, "Expected one production launch directive")
    lines[launch[0]] = "ExecStart=" + " ".join(arguments) + "\n"
    updated = "".join(lines)
    require(not pattern.search(updated), "Retired reference remains in base unit")
    return updated


def verify_references(root, pattern, loaded_files, config_roots, kept, allowed_fragment):
    def walk(directory):
        def on_error(error):
            raise error
        for folder, dirs, files in os.walk(directory, onerror=on_error):
            for name in dirs + files:
                yield Path(folder, name)

    unit_roots = run("systemd-analyze", "unit-paths").splitlines()
    require(bool(unit_roots) and all(Path(p).is_absolute() for p in unit_roots), "Could not enumerate systemd paths")
    roots = set(unit_roots) | set(config_roots)
    known = re.compile(re.escape(str(root)) + r"/(?:production-[0-9a-f]+|"
                       + "|".join(re.escape(p.name) for p in kept) + r")(?=/|[\s'\";]|$)")
    files = set(loaded_files)
    for directory in map(Path, roots):
        if directory.is_dir():
            files.update(walk(directory))
    for path in sorted(files):
        resolved = path.resolve()
        require(not pattern.search(str(resolved)), f"Configuration link references retired release: {path.name}")
        if resolved != allowed_fragment and path.is_file():
            content = path.read_text(errors="replace")
            require(not pattern.search(content), f"Configuration references retired release: {path.name}")
            if path in loaded_files or any(path.is_relative_to(directory) for directory in unit_roots):
                for line in content.splitlines():
                    if not line.lstrip().startswith(("#", ";")):
                        require(str(root) not in known.sub("", line),
                                f"Nonliteral systemd release reference: {path.name}")

    for release in kept:
        for path in walk(release):
            if path.is_symlink():
                require(not pattern.search(str(path.resolve())), f"Retained release references retired path: {release.name}")
    require(not pattern.search(run("findmnt", "-rn", "-o", "TARGET")), "Mount found in retired release")
    verify_running_paths(pattern)


def verify_running_paths(pattern):
    for process in Path("/proc").iterdir():
        if not process.name.isdecimal():
            continue
        try:
            links = [process / key for key in ("cwd", "exe", "root")] + list((process / "fd").iterdir())
            for link in links:
                try:
                    target = os.readlink(link)
                except (FileNotFoundError, ProcessLookupError):
                    continue
                require(not pattern.search(target), f"Process {process.name} references retired release")
            require(not pattern.search((process / "maps").read_text(errors="replace")),
                    f"Process {process.name} maps retired release files")
        except (FileNotFoundError, ProcessLookupError):
            continue


def remove_candidates(root, candidates, fragment, original, updated, pending, output,
                      report, protected, backup_state, request, live_state, preview_state, verify):
    mode = stat.S_IMODE(fragment.stat().st_mode)
    if updated != original:
        place = Path(tempfile.mkdtemp(prefix="website-release-retirement-", dir=request["unitArchiveRoot"]))
        shutil.copy2(fragment, place / fragment.name)
    atomic_write(pending, json.dumps(report))
    quarantine = Path(tempfile.mkdtemp(prefix=".retired-", dir=root))
    moved = []
    try:
        if updated != original:
            atomic_write(fragment, updated, mode)
            run("systemd-analyze", "verify", "--man=no", str(fragment))
            run("systemctl", "daemon-reload")
        require(service_state(request["productionUnit"]) == live_state
                and service_state(request["previewUnit"]) == preview_state, "Effective systemd configuration changed")
        verify()
        for path in candidates:
            path.rename(quarantine / path.name)
            moved.append(path)
        require(service_state(request["productionUnit"]) == live_state
                and service_state(request["previewUnit"]) == preview_state, "Running site configuration changed")
        health = [run("curl", "-sS", "--max-time", "5", "-o", "/dev/null", "-w", "%{http_code}", url)
                  for url in request["healthUrls"]]
        require(health == request["healthStatuses"], "Site health changed during cleanup")
        require(fingerprint(protected) == backup_state, "Historical backups changed")
    except BaseException:
        for path in reversed(moved):
            (quarantine / path.name).rename(path)
        quarantine.rmdir()
        if updated != original:
            atomic_write(fragment, original, mode)
            run("systemctl", "daemon-reload")
        pending.unlink()
        raise

    run("rm", "-rf", "--one-file-system", "--", str(quarantine))
    require(not quarantine.exists() and all(not path.exists() for path in candidates), "Incomplete removal")
    report["removed"] = [path.name for path in candidates]
    report["freeBytesAfter"] = shutil.disk_usage(root).free
    report["releasedBytes"] = report["freeBytesAfter"] - report["freeBytesBefore"]
    report["releasedGiB"] = round(report["releasedBytes"] / 2**30, 2)
    atomic_write(output, json.dumps(report))
    pending.unlink()
    return report
