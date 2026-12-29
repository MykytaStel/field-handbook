#!/usr/bin/env python3
"""Automated validation & OPSEC audit gate for Field Handbook (zero dependencies).

Checks:
  1. JSON schema, unique IDs, required fields & quiz pairs across content/*.json
  2. Diagram integrity: every referenced diagram exists in src/diagrams.js with valid <svg>
  3. Build output integrity: runs scripts/build.py and verifies dist/ & dist/portable.html
  4. Service Worker precache completeness: every cached asset exists in dist/
  5. OPSEC network audit: verifies zero external URLs / CDN links / trackers in dist/
"""

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "content"
SRC_DIR = ROOT / "src"
DIST_DIR = ROOT / "dist"


def test_content_and_diagrams() -> int:
    diag_src = (SRC_DIR / "diagrams.js").read_text(encoding="utf-8")
    seen_ids = set()
    total = 0

    for path in sorted(CONTENT_DIR.glob("*.json")):
        items = json.loads(path.read_text(encoding="utf-8"))
        assert isinstance(items, list) and len(items) > 0, f"{path.name}: must be non-empty list"
        for idx, card in enumerate(items):
            cid = card.get("id")
            assert cid and isinstance(cid, str), f"{path.name}[{idx}]: missing id"
            assert cid not in seen_ids, f"Duplicate card id: {cid}"
            seen_ids.add(cid)

            for req in ("category", "title", "steps", "quiz_q", "quiz_a"):
                assert card.get(req), f"{cid}: missing required field {req!r}"
            assert isinstance(card["steps"], list) and len(card["steps"]) >= 3, f"{cid}: needs >=3 steps"

            diag = card.get("diagram")
            if diag:
                assert f'"{diag}":' in diag_src, f"{cid}: diagram {diag!r} not defined in src/diagrams.js"

            total += 1

    assert diag_src.count("<svg ") == diag_src.count("</svg>"), "Unbalanced <svg> tags in src/diagrams.js"
    return total


def test_build_and_sw() -> None:
    res = subprocess.run([sys.executable, str(ROOT / "scripts" / "build.py")], capture_output=True, text=True)
    assert res.returncode == 0, f"build.py failed: {res.stderr}"

    sw_text = (DIST_DIR / "sw.js").read_text(encoding="utf-8")
    m = re.search(r"const PRECACHE_URLS = (\[.*?\]);", sw_text)
    assert m, "PRECACHE_URLS not found in dist/sw.js"
    urls = json.loads(m.group(1))
    assert len(urls) >= 12, f"Suspiciously short precache list: {urls}"
    manifest = json.loads((DIST_DIR / 'manifest.json').read_text(encoding='utf-8'))
    assert manifest.get('display') == 'standalone' and manifest.get('start_url') == './', 'Invalid manifest.json'

    for u in urls:
        if u == "./":
            continue
        rel = u.removeprefix("./")
        target = DIST_DIR / rel
        assert target.is_file(), f"Precache asset missing in dist/: {rel}"

    portable = (DIST_DIR / "portable.html").read_text(encoding="utf-8")
    assert "window.__INLINE_DATA__" in portable, "portable.html missing embedded card data"
    for token in ("__BUILD_VERSION__", "__PWA_HEAD__", "__STYLES_BLOCK__", "__SCRIPTS_BLOCK__"):
        assert token not in portable, f"Unreplaced template token {token} in portable.html"


def test_opsec_no_external_calls() -> None:
    url_re = re.compile(r"https?://[^\s\x22\x27<>)]+", re.IGNORECASE)
    allowed_snippets = {"http://www.w3.org/2000/svg"}

    for path in sorted(DIST_DIR.glob("*")):
        if not path.is_file():
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for match in url_re.finditer(text):
            url = match.group(0)
            if url in allowed_snippets:
                continue
            raise AssertionError(f"OPSEC violation: external URL {url!r} found in dist/{path.name}")

        assert "//cdn." not in text and "fonts.googleapis" not in text, (
            f"OPSEC violation: external CDN reference found in dist/{path.name}"
        )



def test_js_sanity() -> None:
    for path in sorted(SRC_DIR.glob("*.js")):
        text = path.read_text(encoding="utf-8")
        assert ".join(\x22\n\x22)" not in text, f"Broken literal newline inside .join() in {path.name}"
        assert ".split(\x22\n\x22)" not in text, f"Broken literal newline inside .split() in {path.name}"
        # Basic check: no empty unclosed string literal at end of line like `.join("`
        for lineno, line in enumerate(text.splitlines(), 1):
            stripped = line.rstrip()
            if stripped.endswith('.join("') or stripped.endswith('.split("'):
                raise AssertionError(f"Broken string literal in {path.name}:{lineno}")


def main() -> None:
    test_js_sanity()
    card_count = test_content_and_diagrams()
    test_build_and_sw()
    test_opsec_no_external_calls()
    print(f"ALL CHECKS PASSED: {card_count} cards, SW precache verified, 0 external network URLs (OPSEC clean).")


if __name__ == "__main__":
    main()
