"""Turn the rendered layers into small images and one list the page can read.

Light is stored as (value / scale) ^ (1 / 2.2) in eight bits, so the shader can
turn it back into real light, add the layers and expose the result once.

usage: encode.py <full> <core> <lights> <tram> <out>
"""

import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mix import load  # noqa: E402

full, core, lights, tram, out = sys.argv[1:6]
Q = int(sys.argv[6]) if len(sys.argv) > 6 else 82
os.makedirs(out, exist_ok=True)
meta = {
    k: json.load(open(os.path.join(d, "layout.json")))
    for k, d in (("full", full), ("core", core), ("lights", lights), ("tram", tram))
}
layers = []


def put(name, rgb, rect, kind, lod=0, q=Q, scale=None):
    s = scale or max(0.02, float(np.percentile(rgb, 99.7)))
    v = np.power(np.clip(rgb / s, 0, 1), 1 / 2.2)
    f = f"{name}.webp"
    Image.fromarray((v * 255 + 0.5).astype(np.uint8)).save(
        os.path.join(out, f), quality=q, method=6
    )
    layers.append(
        {
            "name": name,
            "kind": kind,
            "rect": [round(r, 4) for r in rect],
            "scale": round(s, 5),
            "lod": lod,
        }
    )


def cut(a, rect, want):
    ppu = a.shape[1] / (rect[1] - rect[0])
    x0, x1 = round((want[0] - rect[0]) * ppu), round((want[1] - rect[0]) * ppu)
    y0, y1 = round((rect[3] - want[3]) * ppu), round((rect[3] - want[2]) * ppu)
    x0, y0 = max(0, x0), max(0, y0)
    x1, y1 = min(a.shape[1], x1), min(a.shape[0], y1)
    return a[y0:y1, x0:x1], (
        rect[0] + x0 / ppu,
        rect[0] + x1 / ppu,
        rect[3] - y1 / ppu,
        rect[3] - y0 / ppu,
    )


rooms = meta["full"]["rooms"]
places = {k: (r[0] - 2.2, r[1] + 2.2, r[2] - 1.6, r[3] + 2.6) for k, r in rooms.items()}
t, s = meta["full"]["tunnel"], meta["full"]["silo"]
places["tunnel"] = (-22.5, 22.5, t[2] - 1.2, t[3] + 1.2)
places["silo"] = (s[0] - 1.6, s[1] + 1.4, s[2] - 1, s[3] + 1)

for base in ("day", "am", "pm", "night"):
    a = load(os.path.join(full, base + ".exr"))
    put(base, a[..., :3], meta["full"]["layers"][base], "base")
    if base == "day":
        m = (np.clip(a[..., 3], 0, 1) * 255).astype(np.uint8)
        Image.fromarray(m).save(os.path.join(out, "ground.webp"), quality=90, method=6)
    c = load(os.path.join(core, base + ".exr"))
    for k, want in places.items():
        p, r = cut(c, meta["core"]["layers"][base], want)
        put(f"{k}-{base}", p[..., :3], r, "base", 1)
a = load(os.path.join(full, "topside.exr"))
put("topside", a[..., :3], meta["full"]["layers"]["topside"], "light")
a = load(os.path.join(full, "standby.exr"))
put("standby", a[..., :3], meta["full"]["layers"]["standby"], "light")
for k in [*rooms, "tunnel", "silo", "beam"]:
    a = load(os.path.join(lights, k + ".exr"))
    put(k, a[..., :3], meta["lights"]["layers"][k], "light")
for k in ("tram-day", "tram-lit", "tram-glow"):
    a = load(os.path.join(tram, k + ".exr"))
    put(k, a[..., :3], meta["tram"]["layers"][k], "tram")
    if k == "tram-day":
        m = (np.clip(a[..., 3], 0, 1) * 255).astype(np.uint8)
        Image.fromarray(m).save(os.path.join(out, "tram-mask.webp"), quality=90, method=6)
with open(os.path.join(out, "scene.json"), "w") as fh:
    json.dump(
        {k: meta["full"][k] for k in ("frame", "rooms", "tunnel", "silo", "shaft", "bay")}
        | {"layers": layers},
        fh,
        separators=(",", ":"),
    )
