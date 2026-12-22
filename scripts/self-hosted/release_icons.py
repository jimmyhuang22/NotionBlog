"""Resolve expected PNGs from the release commit, independently of live HTTP responses."""
import re
import subprocess

ROOT = "public/local/site-icons"
SKINS = ("ink", "apple", "island", "y2k")
VARIANTS = {"light": "favicon-light-96.png", "dark": "favicon-dark-96.png", "apple": "apple-touch-icon.png"}


def endpoint_files(repo, commit):
    if not re.fullmatch(r"[0-9a-f]{40}", commit):
        raise ValueError("Expected a full release commit")
    source = subprocess.check_output(
        ["git", "show", f"{commit}:src/lib/skins.ts"], cwd=repo, encoding="utf-8", timeout=15
    )
    return icon_paths(source)


def icon_paths(source):
    # Only accept an unambiguous literal. Do not execute candidate code on the deployment host.
    defaults = re.findall(
        r"""^\s*export\s+const\s+DEFAULT_SKIN\s*(?::\s*SkinId\s*)?=\s*(['"])([\w-]+)\1\s*;?\s*$""",
        source, re.MULTILINE,
    )
    if len(defaults) != 1 or defaults[0][1] not in SKINS:
        raise ValueError("Unknown or ambiguous DEFAULT_SKIN in release src/lib/skins.ts")
    default = defaults[0][1]
    endpoints = {}
    for skin in SKINS:
        for variant, filename in VARIANTS.items():
            if skin == "y2k" and variant == "dark":
                filename = VARIANTS["light"]
            endpoints[f"/site-icon/{variant}?skin={skin}"] = f"{ROOT}/{skin}/{filename}"
    endpoints["/favicon.ico"] = endpoints[f"/site-icon/light?skin={default}"]
    return endpoints
