#!/usr/bin/env python3
"""Zero-dependency builder for Field Handbook PWA and single-file portable backup.

Reads:
  content/*.json
  src/index.template.html, src/styles.css, src/nav.js, src/exif.js, src/crypto.js, src/app.js
  pwa/manifest.json, pwa/sw.js, pwa/icon.svg

Writes:
  dist/index.html (+ assets, data.json, manifest.json, sw.js, icon.svg)
  dist/portable.html (100% self-contained single HTML file for offline USB / backup Android)
"""

import hashlib
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT_DIR = ROOT / "content"
SRC_DIR = ROOT / "src"
PWA_DIR = ROOT / "pwa"
DIST_DIR = ROOT / "dist"

JS_ORDER = ["diagrams.js", "qr.js", "nav.js", "v21_ui.js", "v22_nav_plus.js", "exif.js", "crypto.js", "uav.js", "squad.js", "v23_squad_plus.js", "v24_srs.js", "field_ready.js", "fieldops.js", "app.js"]


def load_all_cards() -> list[dict]:
    cards: list[dict] = []
    seen_ids: set[str] = set()
    for path in sorted(CONTENT_DIR.glob("*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, list):
            raise ValueError(f"{path.name} must contain a JSON array of cards")
        for idx, item in enumerate(data):
            cid = item.get("id")
            if not cid or cid in seen_ids:
                raise ValueError(f"Missing or duplicate card id in {path.name} at index {idx}: {cid}")
            seen_ids.add(cid)
            cards.append(item)
    return cards


def compute_build_version(cards_json: str) -> str:
    h = hashlib.sha256()
    h.update(cards_json.encode("utf-8"))
    for p in [
        SRC_DIR / "index.template.html",
        SRC_DIR / "styles.css",
        *[SRC_DIR / name for name in JS_ORDER],
        PWA_DIR / "manifest.json",
        PWA_DIR / "icon.svg",
    ]:
        h.update(p.read_bytes())
    return "v2.4.0-" + h.hexdigest()[:8]


def main() -> None:
    cards = load_all_cards()
    cards_json = json.dumps(cards, ensure_ascii=False, separators=(",", ":"))
    build_version = compute_build_version(cards_json)

    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    # Copy modular assets for PWA
    (DIST_DIR / "data.json").write_text(cards_json, encoding="utf-8")
    shutil.copy2(SRC_DIR / "styles.css", DIST_DIR / "styles.css")
    for js_name in JS_ORDER:
        shutil.copy2(SRC_DIR / js_name, DIST_DIR / js_name)
    shutil.copy2(PWA_DIR / "manifest.json", DIST_DIR / "manifest.json")
    shutil.copy2(PWA_DIR / "icon.svg", DIST_DIR / "icon.svg")

    template = (SRC_DIR / "index.template.html").read_text(encoding="utf-8")

    # 1. Build PWA index.html
    pwa_head = (
        '<link rel="manifest" href="./manifest.json">\n'
        '  <link rel="icon" href="./icon.svg" type="image/svg+xml">\n'
        '  <link rel="apple-touch-icon" href="./icon.svg">'
    )
    pwa_styles = '<link rel="stylesheet" href="./styles.css">'
    pwa_scripts = "\n  ".join(f'<script src="./{name}"></script>' for name in JS_ORDER)

    pwa_html = (
        template
        .replace("__BUILD_VERSION__", build_version)
        .replace("__PWA_HEAD__", pwa_head)
        .replace("__STYLES_BLOCK__", pwa_styles)
        .replace("__SCRIPTS_BLOCK__", pwa_scripts)
    )
    (DIST_DIR / "index.html").write_text(pwa_html, encoding="utf-8")

    # 2. Build sw.js with exact precache list & content hash
    precache = [
        "./",
        "./index.html",
        "./styles.css",
        "./data.json",
        "./manifest.json",
        "./icon.svg",
        *[f"./{name}" for name in JS_ORDER],
    ]
    sw_src = (PWA_DIR / "sw.js").read_text(encoding="utf-8")
    sw_out = (
        sw_src
        .replace("__BUILD_VERSION__", build_version)
        .replace("__PRECACHE_URLS__", json.dumps(precache, ensure_ascii=False))
    )
    (DIST_DIR / "sw.js").write_text(sw_out, encoding="utf-8")

    # 3. Build self-contained single-file portable.html
    css_inline = (SRC_DIR / "styles.css").read_text(encoding="utf-8")
    js_inline_parts = [f"window.__INLINE_DATA__ = {cards_json};"]
    for js_name in JS_ORDER:
        js_inline_parts.append((SRC_DIR / js_name).read_text(encoding="utf-8"))
    js_inline = "\n\n".join(js_inline_parts).replace("</script>", "<\\/script>")

    portable_html = (
        template
        .replace("__BUILD_VERSION__", f"{build_version}-portable")
        .replace("__PWA_HEAD__", "")
        .replace("__STYLES_BLOCK__", f"<style>\n{css_inline}\n</style>")
        .replace("__SCRIPTS_BLOCK__", f"<script>\n{js_inline}\n</script>")
    )
    (DIST_DIR / "portable.html").write_text(portable_html, encoding="utf-8")

    sums = []
    for p in sorted(DIST_DIR.iterdir()):
        if p.is_file() and p.name != "SHA256SUMS":
            sums.append(f"{hashlib.sha256(p.read_bytes()).hexdigest()}  {p.name}")
    (DIST_DIR / "SHA256SUMS").write_text("\n".join(sums) + "\n", encoding="utf-8")
    print(f"Built Field Handbook {build_version}: {len(cards)} cards")
    print(f"  PWA dir:      {DIST_DIR}")
    print(f"  Portable:     {DIST_DIR / 'portable.html'} ({(DIST_DIR / 'portable.html').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
