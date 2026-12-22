import sys
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts/self-hosted"))
from release_icons import endpoint_files, icon_paths


class ReleaseIcons(unittest.TestCase):
    def test_release_commit_overrides_checkout(self):
        commit = "a" * 40
        for skin in ("ink", "apple", "island", "y2k"):
            with self.subTest(skin=skin), patch("subprocess.check_output", return_value=f'export const DEFAULT_SKIN: SkinId = "{skin}";') as read:
                paths = endpoint_files(ROOT, commit)
                self.assertEqual(read.call_args.args[0], ["git", "show", f"{commit}:src/lib/skins.ts"])
                self.assertEqual(paths["/favicon.ico"], f"public/local/site-icons/{skin}/favicon-light-96.png")

    def test_current_source_and_all_explicit_icons(self):
        paths = icon_paths((ROOT / "src/lib/skins.ts").read_text())
        self.assertEqual(len(paths), 13)
        for skin in ("ink", "apple", "island", "y2k"):
            for variant in ("light", "dark", "apple"):
                scheme = "light" if skin == "y2k" else variant
                filename = "apple-touch-icon.png" if variant == "apple" else f"favicon-{scheme}-96.png"
                self.assertEqual(paths[f"/site-icon/{variant}?skin={skin}"], f"public/local/site-icons/{skin}/{filename}")

    def test_no_fallback(self):
        declaration = "export const DEFAULT_SKIN = 'ink';\n"
        for source in ("", declaration * 2, declaration.replace("ink", "missing"), "export const DEFAULT_SKIN = getSkin();"):
            with self.assertRaises(ValueError):
                icon_paths(source)
        with self.assertRaises(ValueError):
            endpoint_files(ROOT, "HEAD")
