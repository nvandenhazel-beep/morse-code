#!/usr/bin/env python3
"""
Bouwt een volledig zelfstandig (single-file) HTML-bestand van Morse-Code
zonder externe CDNs of fetch()-calls, zodat het direct offline in elke browser
of artifact-preview draait.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

JS_FILES = [
    "js/engine/rng.js",
    "js/engine/morse/morseTable.js",
    "js/engine/morse/timing.js",
    "js/engine/morse/keyDecoder.js",
    "js/engine/morse/scoring.js",
    "js/engine/morse/hints.js",
    "js/engine/morse/progress.js",
    "js/engine/morse/generator.js",
    "js/engine/morse/storage.js",
    "js/ui/morse/morseAudio.js",
    "js/ui/morse/seindossierView.js",
    "js/ui/morse/signalInspectorView.js",
    "js/ui/morse/sandboxView.js",
    "js/ui/morse/worldMapView.js",
    "js/ui/morse/lessonView.js",
    "js/ui/morse/morseOverlay.js",
]


def strip_esm(code: str) -> str:
    code = re.sub(
        r'^\s*import\s+[\s\S]*?from\s+[\'"][^\'"]+[\'"];?\s*$',
        "",
        code,
        flags=re.MULTILINE,
    )
    code = re.sub(
        r"^\s*export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)",
        "",
        code,
        flags=re.MULTILINE,
    )
    return code.strip()


def build_html() -> str:
    css = (ROOT / "css/morse.css").read_text(encoding="utf-8")
    worlds = json.loads((ROOT / "data/morse/worlds.json").read_text(encoding="utf-8"))
    levels = json.loads((ROOT / "data/morse/levels.json").read_text(encoding="utf-8"))
    dictionary = json.loads((ROOT / "data/morse/dictionary.json").read_text(encoding="utf-8"))

    parts = [
        f"const INLINE_MORSE_WORLDS = {json.dumps(worlds, ensure_ascii=False, separators=(',', ':'))};",
        f"const INLINE_MORSE_LEVELS = {json.dumps(levels, ensure_ascii=False, separators=(',', ':'))};",
        f"const INLINE_MORSE_DICTIONARY = {json.dumps(dictionary, ensure_ascii=False, separators=(',', ':'))};",
    ]

    for rel in JS_FILES:
        cleaned = strip_esm((ROOT / rel).read_text(encoding="utf-8"))
        if rel == "js/ui/morse/morseOverlay.js":
            cleaned = re.sub(r"async function loadMorseJson[\s\S]*?\n\}\n", "", cleaned)
            cleaned = cleaned.replace(
                """  const [worlds, levels, dictionary] = await Promise.all([
    loadMorseJson('../../../data/morse/worlds.json'),
    loadMorseJson('../../../data/morse/levels.json'),
    loadMorseJson('../../../data/morse/dictionary.json'),
  ]);""",
                "  const worlds = INLINE_MORSE_WORLDS;\n  const levels = INLINE_MORSE_LEVELS;\n  const dictionary = INLINE_MORSE_DICTIONARY;",
            )
        parts.append(f"// ===== {rel} =====\n{cleaned}")

    parts.append(
        """
(function bootMorseCodeStandalone() {
  const rootEl = document.getElementById('morse-code-root');
  mountMorseCode(rootEl).catch((err) => {
    rootEl.innerHTML = '';
    const box = document.createElement('div');
    box.style.cssText = 'padding:24px;font-family:sans-serif;color:#f87171;background:#0c1117;min-height:100vh';
    const h2 = document.createElement('h2');
    h2.textContent = 'Kon Morse-Code niet starten';
    const pre = document.createElement('pre');
    pre.textContent = String(err && err.stack ? err.stack : err);
    box.append(h2, pre);
    rootEl.appendChild(box);
  });
})();
"""
    )

    bundle_js = "\n\n".join(parts)
    bundle_js = bundle_js.replace("</script>", "<\\/script>")

    return f"""<!-- Morse-Code Standalone Build -->
<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Morse-Code — Studio &amp; Micro-Learning</title>
  <link
    rel="icon"
    type="image/svg+xml"
    href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%2311161d' stroke='%23f5a623' stroke-width='2'/%3E%3Ccircle cx='10' cy='16' r='3' fill='%233ddc97'/%3E%3Crect x='16' y='13.5' width='10' height='5' rx='2.5' fill='%23f5a623'/%3E%3C/svg%3E"
  />
  <style>
{css}
  </style>
</head>
<body>
  <div id="morse-code-root"></div>
  <script>
{bundle_js}
  </script>
</body>
</html>
"""


def main() -> None:
    html = build_html()
    out_path = ROOT / "morse-code-standalone.html"
    out_path.write_text(html, encoding="utf-8")
    print(f"OK: {out_path} gegenereerd ({len(html)} tekens).")


if __name__ == "__main__":
    main()
