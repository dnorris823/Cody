"""Builds the mock into single files that open with no server and no network.

    python docs/themes/jet-age-globe/src/build.py <folder with the Fontsource packages>

The first file is docs/themes/jet-age-globe-mock.html. Any second argument is a
folder for the two smaller builds that a chat thread can show.
"""

import base64
import sys
from pathlib import Path

HERE = Path(__file__).parent
FONTS = Path(sys.argv[1])
FACES = {
    ("Special Gothic Variable", "400 700"): "@fontsource-variable/special-gothic/files/special-gothic-latin-wght-normal.woff2",
    ("Special Gothic Condensed One", "400"): "@fontsource/special-gothic-condensed-one/files/special-gothic-condensed-one-latin-400-normal.woff2",
    ("Special Gothic Expanded One", "400"): "@fontsource/special-gothic-expanded-one/files/special-gothic-expanded-one-latin-400-normal.woff2",
}


def read(name: str) -> str:
    return (HERE / name).read_text(encoding="utf8")


def page(frames: str, look: dict[str, str]) -> str:
    faces = "".join(
        f'@font-face{{font-family:"{family}";font-weight:{weight};src:url(data:font/woff2;base64,'
        f'{base64.b64encode((FONTS / path).read_bytes()).decode()}) format("woff2")}}'
        for (family, weight), path in FACES.items()
    )
    chrome = read("page.css")
    for key, value in look.items():
        chrome = chrome.replace(key, value)
    script = "\n".join(read(f) for f in ("world.js", "palette.js", "globe.js", "data.js", "printer.js", "app.js", "page.js"))
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width, initial-scale=1">'
        f"<title>Jet Age, the globe</title><style>{faces}{read('style.css')}{read('printer.css')}{chrome}</style></head>"
        f'<body><div class="frames"></div><script>const FRAMES={frames};\n{script}</script></body></html>'
    )


PHONES = (
    '[{width:390,height:844,mode:"light",page:"summary"},'
    '{width:390,height:844,mode:"dark",page:"summary",wideOnly:true}]'
)
DESK = '[{width:1280,height:820,mode:"light",page:"summary"}]'
DESK_SMALL = '[{width:1080,height:760,mode:"light",page:"summary"}]'
OWN = {"PAGE_BG": "#d3dade", "PAGE_INK": "#04263e", "BTN_BG": "#01426a", "BTN_INK": "#ffffff"}
CHAT = {
    "PAGE_BG": "transparent",
    "PAGE_INK": "var(--foreground)",
    "BTN_BG": "var(--secondary)",
    "BTN_INK": "var(--secondary-foreground, var(--foreground))",
}

full = page(f"[{PHONES},{DESK}]", {**OWN, "body { margin: 0;": "body { margin: 0; padding: 28px 16px;"})
(HERE.parent.parent / "jet-age-globe-mock.html").write_text(full, encoding="utf8", newline="\n")
if len(sys.argv) > 2:
    out = Path(sys.argv[2])
    (out / "phones.html").write_text(page(f"[{PHONES}]", CHAT), encoding="utf8", newline="\n")
    (out / "desk.html").write_text(page(f"[{DESK_SMALL}]", CHAT), encoding="utf8", newline="\n")
