"""Mix light layers into a preview, the same way the shader in the page does.

usage: mix.py <dir> <out.png> layer=amount[:r,g,b] ...
"""

import json
import os
import sys

import bpy
import numpy as np
from PIL import Image


def load(path):
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "Non-Color"
    w, h = im.size
    a = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1]


def tone(x):
    """A soft filmic curve. It keeps mid greys and rolls the lamps off."""
    x = np.maximum(x, 0)
    y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
    return np.clip(y, 0, 1)


def srgb(x):
    return np.where(
        x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-8), 1 / 2.4) - 0.055
    )


if __name__ == "__main__":
    d, out, *parts = sys.argv[1:]
    meta = json.load(open(os.path.join(d, "layout.json")))
    F = meta["frame"]
    acc = alpha = None
    base = None
    for p in parts:
        name, amt = p.split("=")
        tint = (1, 1, 1)
        if ":" in amt:
            amt, t = amt.split(":")
            tint = tuple(float(v) for v in t.split(","))
        a = load(os.path.join(d, name + ".exr"))
        r = meta["layers"][name]
        if acc is None:
            acc = np.zeros(a.shape[:2] + (3,), np.float32)
            alpha = a[..., 3]
            base = r
            ppu = a.shape[1] / (r[1] - r[0])
        y0 = round((base[3] - min(r[3], base[3])) * ppu)
        x0 = round((max(r[0], base[0]) - base[0]) * ppu)
        h = min(a.shape[0], acc.shape[0] - y0)
        w = min(a.shape[1], acc.shape[1] - x0)
        acc[y0 : y0 + h, x0 : x0 + w] += a[:h, :w, :3] * float(amt) * np.array(tint, np.float32)
    rgb = srgb(tone(acc))
    day = any(p.startswith("day=") and float(p.split("=")[1].split(":")[0]) > 0.3 for p in parts)
    top, low = (
        ((0.62, 0.76, 0.80), (0.93, 0.90, 0.82))
        if day
        else ((0.05, 0.08, 0.13), (0.30, 0.27, 0.30))
    )
    g = np.linspace(0, 1, rgb.shape[0])[:, None, None]
    s = np.array(top) * (1 - np.clip(g * 3, 0, 1)) + np.array(low) * np.clip(g * 3, 0, 1)
    rgb = rgb * 1 + s * (1 - alpha[..., None])
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(out)
