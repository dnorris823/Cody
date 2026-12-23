"""Paints every texture in the facility, 64 by 64 pixels each, in code.

The look is 1998: the geometry is boxes, so the texture carries the rivets, the
grime and the shading. Nothing is copied from any game.

A pixel is solid, cut out, or bright. A bright pixel is a lamp: it glows with
its room's lights and ignores the lightmap.
"""

import numpy as np
from PIL import Image

N = 64
CUT, SOLID, BRIGHT = 0, 128, 255


def rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], np.float32)


class Tex:
    def __init__(self, name, colour, seed=None, w=N, h=N):
        self.name = name
        self.w, self.h = w, h
        self.r = np.random.default_rng(seed if seed is not None else sum(map(ord, name)) * 7)
        self.c = np.zeros((h, w, 3), np.float32) + rgb(colour)
        self.a = np.full((h, w), SOLID, np.uint8)

    # ------------------------------------------------------------- surface
    def noise(self, freq):
        """Smooth noise that tiles."""
        g = self.r.random((freq, freq)).astype(np.float32)
        y, x = np.mgrid[0 : self.h, 0 : self.w].astype(np.float32)
        y, x = y / self.h * freq, x / self.w * freq
        yi, xi = y.astype(int), x.astype(int)
        fy, fx = y - yi, x - xi
        fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
        a, b = g[yi % freq, xi % freq], g[yi % freq, (xi + 1) % freq]
        c, d = g[(yi + 1) % freq, xi % freq], g[(yi + 1) % freq, (xi + 1) % freq]
        return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy

    def mul(self, m):
        self.c *= m[..., None] if getattr(m, "ndim", 0) == 2 else m
        return self

    def speck(self, amp=0.06):
        """The grit every surface had, one pixel at a time."""
        return self.mul(1 + (self.r.random((self.h, self.w)).astype(np.float32) - 0.5) * 2 * amp)

    def mottle(self, amp=0.14, freq=5):
        n = self.noise(freq) * 0.6 + self.noise(freq * 2) * 0.4
        return self.mul(1 + (n - 0.5) * 2 * amp)

    def streaks(self, amp=0.12, y0=0, y1=None, freq=22):
        """Runs of dirty water down a wall."""
        y1 = y1 or self.h
        col = self.r.random(self.w).astype(np.float32)
        col = np.where(col > 0.62, col, 0.62) - 0.62
        fall = np.zeros(self.h, np.float32)
        fall[y0:y1] = np.linspace(1, 0.15, y1 - y0)
        return self.mul(1 - col[None, :] / 0.38 * fall[:, None] * amp * 1.6)

    def grime(self, amp=0.35, size=14, top=0.0):
        """Dirt gathers where the wall meets the floor."""
        y = np.arange(self.h, dtype=np.float32)
        d = np.clip((y - (self.h - size)) / size, 0, 1)
        n = 0.55 + 0.9 * self.noise(9)
        m = 1 - d[:, None] ** 1.4 * n * amp
        if top:
            t = np.clip((10 - y) / 10, 0, 1)
            m *= 1 - t[:, None] * top
        return self.mul(np.clip(m, 0, 2))

    def stain(self, x, y, r, colour, amount=0.5):
        yy, xx = np.mgrid[0 : self.h, 0 : self.w]
        dx = np.minimum(abs(xx - x), self.w - abs(xx - x))
        d = np.hypot(dx, yy - y) / r + (self.noise(8) - 0.5) * 0.9
        k = np.clip(1.2 - d, 0, 1)[..., None] * amount
        self.c = self.c * (1 - k) + rgb(colour) * k
        return self

    # --------------------------------------------------------------- shapes
    def rect(self, x0, y0, x1, y1, colour, a=None, amp=0.05):
        s = np.s_[max(0, y0) : y1, max(0, x0) : x1]
        n = 1 + (self.r.random(self.c[s].shape[:2]).astype(np.float32) - 0.5) * 2 * amp
        self.c[s] = rgb(colour) * n[..., None]
        if a is not None:
            self.a[s] = a
        return self

    def shade(self, x0, y0, x1, y1, k):
        self.c[max(0, y0) : y1, max(0, x0) : x1] *= k
        return self

    def bevel(self, x0, y0, x1, y1, hi=1.35, lo=0.6):
        """A panel edge, lit from the top left, painted on by hand."""
        self.shade(x0, y0, x1, y0 + 1, hi).shade(x0, y0 + 1, x0 + 1, y1, (1 + hi) / 2)
        return self.shade(x0, y1 - 1, x1, y1, lo).shade(x1 - 1, y0, x1, y1 - 1, (1 + lo) / 2)

    def seam(self, x=None, y=None):
        if x is not None:
            self.shade(x, 0, x + 1, self.h, 0.55).shade(x + 1, 0, x + 2, self.h, 1.18)
        if y is not None:
            self.shade(0, y, self.w, y + 1, 0.55).shade(0, y + 1, self.w, y + 2, 1.18)
        return self

    def rivet(self, x, y):
        self.shade(x, y, x + 1, y + 1, 1.6).shade(x + 1, y, x + 2, y + 1, 1.15)
        return self.shade(x, y + 1, x + 2, y + 2, 0.5)

    def rivets(self, y, step=8, x0=3):
        for x in range(x0, self.w, step):
            self.rivet(x, y)
        return self

    def disc(self, x, y, r, colour, a=None, amp=0.05, ry=None):
        yy, xx = np.mgrid[0 : self.h, 0 : self.w]
        m = ((xx + 0.5 - x) / r) ** 2 + ((yy + 0.5 - y) / (ry or r)) ** 2 <= 1
        n = 1 + (self.r.random(m.sum()).astype(np.float32) - 0.5) * 2 * amp
        self.c[m] = rgb(colour) * n[:, None]
        if a is not None:
            self.a[m] = a
        return self

    def hazard(self, y0, y1, size=8, a="#c9a01e", b="#1c1a17"):
        yy, xx = np.mgrid[y0:y1, 0 : self.w]
        m = ((xx + yy) // size) % 2 == 0
        self.c[y0:y1] = np.where(m[..., None], rgb(a), rgb(b))
        return self.shade(0, y0, self.w, y0 + 1, 1.2).shade(0, y1 - 1, self.w, y1, 0.6)

    def lines(self, x0, y0, x1, n, colour="#2a2a26", gap=2):
        """Lines of writing too small to read, as every sign had."""
        for i in range(n):
            w = int((x1 - x0) * (0.55 + 0.45 * self.r.random()))
            self.rect(x0, y0 + i * gap, x0 + w, y0 + i * gap + 1, colour)
        return self

    def clear(self):
        self.a[:] = CUT
        return self

    def tile(self, sx, sy, gap="#4a4a44", var=0.08):
        for y in range(0, self.h, sy):
            for x in range(0, self.w, sx):
                self.shade(x, y, x + sx, y + sy, 1 + (self.r.random() - 0.5) * 2 * var)
                self.shade(x, y, x + sx, y + 1, 1.12).shade(x, y, x + 1, y + sy, 1.08)
                self.rect(x, y + sy - 1, x + sx, y + sy, gap)
                self.rect(x + sx - 1, y, x + sx, y + sy, gap)
        return self


OUT = []


def tex(name, colour, **kw):
    t = Tex(name, colour, **kw)
    OUT.append(t)
    return t


# ---------------------------------------------------------------------- walls


def wall(name, up, down, stripe, dado=40, tile=0, pipes=True):
    """One bay of wall, floor to ceiling: 64 pixels for about five metres."""
    t = tex(name, up).mottle(0.12, 4)
    if tile:
        t.tile(tile, tile, "#6f7a76", 0.05)
    else:
        for x in (0, 32):
            t.seam(x=x)
        t.seam(y=20)
    t.streaks(0.16, 0, dado)
    t.rect(0, dado, N, N, down, amp=0.05)
    t.rect(0, dado - 3, N, dado, stripe).shade(0, dado - 3, N, dado - 2, 1.25).shade(
        0, dado - 1, N, dado, 0.6
    )
    s = Tex("x", down, seed=len(OUT))
    t.c[dado:] *= (1 + (s.noise(6)[dado:] - 0.5) * 0.35)[..., None]
    for x in (0, 16, 32, 48):
        t.shade(x, dado, x + 1, N, 0.7).shade(x + 1, dado, x + 2, N, 1.12)
    t.rect(0, N - 4, N, N, "#2d2b27").shade(0, N - 4, N, N - 3, 1.5)
    if pipes:
        t.rect(0, 4, N, 7, "#6d6a60").shade(0, 4, N, 5, 1.4).shade(0, 6, N, 7, 0.5).shade(
            0, 7, N, 9, 0.7
        )
    return t.grime(0.4, 12, top=0.35).speck(0.05)


wall("w-green", "#7f9482", "#435c4b", "#b9a13f")
wall("w-beige", "#9c8f74", "#5d4d38", "#8e3e22")
wall("w-blue", "#7d8a86", "#33475a", "#b06a26")
wall("w-tan", "#8f8265", "#4c4a34", "#a4702a")
wall("w-tile", "#a5b0a9", "#2f6670", "#2b3f44", dado=44, tile=8, pipes=False)

t = tex("w-chamber", "#5c6656").mottle(0.2, 5)
for x in (0, 32):
    t.rect(x, 0, x + 5, N, "#474b41").bevel(x, 0, x + 5, N)
    for y in range(4, N, 10):
        t.rivet(x + 1, y)
t.seam(y=31).stain(20, 40, 14, "#6b3d1f", 0.55).stain(50, 14, 11, "#5f3a20", 0.45).streaks(
    0.3
).speck(0.09)

t = tex("w-chamber-lo", "#3f4a3f").mottle(0.22, 5)
for x in range(0, N, 8):
    t.shade(x, 0, x + 2, N, 1.25).shade(x + 5, 0, x + 8, N, 0.62)
t.hazard(0, 7).stain(12, 50, 13, "#63391d", 0.5).grime(0.55, 24).speck(0.08)

t = tex("concrete", "#8b887c").mottle(0.16, 4).seam(x=0).seam(y=0).seam(y=32)
for x in (10, 52):
    for y in (8, 24, 40, 56):
        t.disc(x, y, 1.6, "#55534b")
t.streaks(0.2).stain(40, 20, 12, "#5e5a4e", 0.4).speck(0.08)

t = tex("concrete-dark", "#5c5a53").mottle(0.2, 4).seam(y=0).seam(x=31).streaks(0.25).speck(0.1)

t = tex("lip", "#a19d8f").mottle(0.12, 6).speck(0.09)
for _ in range(26):
    x, y = t.r.integers(0, 62, 2)
    t.shade(x, y, x + 2, y + 1, 0.62)
t.bevel(0, 0, N, N, 1.2, 0.6)

t = tex("ceiling", "#6d6b62").mottle(0.12, 5)
t.tile(16, 16, "#3a3934", 0.1).speck(0.1).stain(20, 36, 9, "#57431f", 0.4)

# --------------------------------------------------------------------- floors


def floor(name, a, b, size=16, wear=0.2):
    t = tex(name, a)
    for y in range(0, N, size):
        for x in range(0, N, size):
            if (x // size + y // size) % 2:
                t.rect(x, y, x + size, y + size, b, amp=0.02)
    t.mottle(wear, 5)
    for k in range(0, N, size):
        t.shade(k, 0, k + 1, N, 0.72).shade(0, k, N, k + 1, 0.72)
    return t.speck(0.07)


floor("f-green", "#5c6b5c", "#4d5b4f")
floor("f-red", "#7a4433", "#6a3a2c", 16, 0.25)
floor("f-tan", "#8c7550", "#7a6545", 16, 0.22)
floor("f-white", "#a4aba2", "#8d958d", 8, 0.12)
t = floor("f-grey", "#6f6e66", "#696860", 32, 0.25)
t.stain(22, 40, 10, "#2c2a24", 0.6).stain(48, 12, 7, "#37332a", 0.5)

t = tex("f-plate", "#595b56").mottle(0.14, 4)
for y in range(0, N, 8):
    for x in range(0, N, 8):
        o = (y // 8 % 2) * 4
        t.shade((x + o) % N, y + 2, (x + o) % N + 3, y + 3, 1.5).shade(
            (x + o) % N, y + 3, (x + o) % N + 3, y + 4, 0.6
        )
t.speck(0.07)

t = tex("f-pad", "#4b4b46").mottle(0.2, 4)
yy, xx = np.mgrid[0:N, 0:N]
q = np.arctan2(yy - 31.5, xx - 31.5)
d = np.hypot(yy - 31.5, xx - 31.5)
ring = (d > 25) & (d < 31)
t.c[ring] = np.where(
    (((q / np.pi + 1) * 12).astype(int) % 2 == 0)[ring][:, None], rgb("#c39a1f"), rgb("#1b1916")
)
for r in (10, 19, 24):
    t.c[abs(d - r) < 0.6] *= 0.5
t.stain(31, 31, 13, "#1d1a15", 0.6).speck(0.09)

# --------------------------------------------------------------------- metals


def metal(name, colour, rust=0.35, plates=True):
    t = tex(name, colour).mottle(0.12, 5)
    if plates:
        t.bevel(0, 0, N, 32).bevel(0, 32, N, N).rivets(3).rivets(28).rivets(35).rivets(60)
    if rust:
        t.stain(14, 30, 10, "#5f351a", rust).stain(46, 58, 12, "#5a3218", rust)
    return t.streaks(0.18).speck(0.07)


metal("m-orange", "#a84a1a", 0.4)
metal("m-yellow", "#b08a24", 0.35)
metal("m-red", "#7e2a1e", 0.3)
metal("m-green", "#4d6350", 0.35)
metal("m-white", "#a9a898", 0.25)
metal("m-grey", "#6b6e69", 0.4)
metal("m-dark", "#3a3c39", 0.35)
metal("m-navy", "#2e4152", 0.3)
t = tex("m-steel", "#7f8482").mottle(0.1, 5)
for y in range(N):
    t.shade(0, y, N, y + 1, 0.86 + 0.28 * t.r.random())
t.speck(0.05)
t = tex("pipe", "#6c5a45").mottle(0.22, 5).rect(0, 0, 5, N, "#4d4a43").rect(32, 0, 37, N, "#4d4a43")
t.shade(0, 0, 1, N, 1.4).shade(32, 0, 33, N, 1.4).stain(20, 30, 14, "#7a3f1b", 0.5).speck(0.1)
t = (
    tex("hazard", "#c9a01e")
    .hazard(0, N, 12)
    .mottle(0.18, 5)
    .stain(30, 40, 12, "#3b3120", 0.45)
    .speck(0.08)
)

t = tex("ring", "#7b7f7b").mottle(0.1, 6)
for x in range(0, N, 8):
    t.shade(x, 8, x + 1, 56, 0.5).shade(x + 1, 8, x + 2, 56, 1.3)
t.rect(0, 0, N, 8, "#4a4d49").rect(0, 56, N, N, "#4a4d49").rivets(3, 6, 1).rivets(59, 6, 1)
t.shade(0, 8, N, 9, 1.5).shade(0, 55, N, 56, 0.5).speck(0.06)

t = tex("capacitor", "#a8a592").mottle(0.1, 5)
for y in range(4, 60, 7):
    t.shade(0, y, N, y + 2, 0.5).shade(0, y + 2, N, y + 3, 1.25)
t.rect(20, 14, 44, 30, "#b08a24").bevel(20, 14, 44, 30).lines(23, 18, 41, 4)
t.streaks(0.25).speck(0.08)

# ------------------------------------------------------------- cut-out metal


def bars(name, colour):
    return tex(name, colour).clear()


t = bars("rail", "#b08a24")
for y in (2, 22):
    t.rect(0, y, N, y + 5, "#b08a24", SOLID).shade(0, y, N, y + 1, 1.35).shade(
        0, y + 4, N, y + 5, 0.55
    )
for x in (0, 32):
    t.rect(x, 2, x + 5, N, "#a07c20", SOLID).shade(x, 2, x + 1, N, 1.3).shade(
        x + 4, 2, x + 5, N, 0.6
    )
t.rect(0, 56, N, N, "#8d6d1d", SOLID)
t = bars("ladder", "#8b8e88")
for x in (4, 54):
    t.rect(x, 0, x + 6, N, "#7d807a", SOLID).shade(x, 0, x + 1, N, 1.4)
for y in range(4, N, 12):
    t.rect(8, y, 56, y + 4, "#8b8e88", SOLID).shade(8, y, 56, y + 1, 1.4).shade(
        8, y + 3, 56, y + 4, 0.55
    )
t = bars("fence", "#777a74")
m = ((xx + yy) % 8 == 0) | ((xx - yy) % 8 == 0)
t.a[m] = SOLID
t.rect(0, 0, N, 3, "#8b8e88", SOLID)
t = bars("grate", "#55564f")
for k in range(0, N, 8):
    t.rect(k, 0, k + 3, N, "#55564f", SOLID).rect(0, k, N, k + 3, "#626359", SOLID)
t.shade(0, 0, N, N, 1.0)
t = bars("lattice", "#a03a22")
for y0, c in ((0, "#9a3520"), (32, "#a9a595")):
    t.rect(0, y0, 5, y0 + 32, c, SOLID).rect(59, y0, 64, y0 + 32, c, SOLID).rect(
        0, y0, N, y0 + 4, c, SOLID
    )
    for i in range(32):
        x = 4 + int(i * 55 / 31)
        t.rect(x, y0 + i, x + 4, y0 + i + 1, c, SOLID).rect(
            60 - x, y0 + i, 64 - x, y0 + i + 1, c, SOLID
        )
t = bars("steelwork", "#6e726d")
t.rect(0, 0, 5, N, "#6e726d", SOLID).rect(59, 0, 64, N, "#5e625d", SOLID).rect(
    0, 0, N, 4, "#6e726d", SOLID
)
for i in range(N):
    x = 4 + int(i * 55 / 63)
    t.rect(x, i, x + 4, i + 1, "#656964", SOLID).rect(60 - x, i, 64 - x, i + 1, "#5a5e59", SOLID)

# ------------------------------------------------------------------- machines

t = tex("console", "#6f7f70").mottle(0.08, 5).rect(0, 0, N, 30, "#4b574c").bevel(0, 0, N, 30)
for y in range(4, 26, 6):
    for x in range(4, 60, 6):
        c = t.r.choice(["#8e2f1f", "#b08a24", "#c8c4b0", "#2b2e2a", "#3f6a4c", "#2b2e2a"])
        t.rect(x, y, x + 4, y + 3, c).shade(x, y, x + 4, y + 1, 1.4)
t.rect(0, 30, N, 34, "#8b9a8a").bevel(4, 38, 30, 60).bevel(34, 38, 60, 60)
for y in range(42, 58, 3):
    t.shade(37, y, 57, y + 1, 0.45)
t.grime(0.4, 12).speck(0.05)


def screen(name, back, ink, kind):
    t = tex(name, "#5d6a5e").bevel(0, 0, N, N).rect(5, 5, 59, 52, back, BRIGHT, 0.03)
    if kind == "wave":
        for x in range(6, 58):
            y = int(28 + 11 * np.sin(x * 0.42) * np.cos(x * 0.09))
            t.rect(x, y, x + 1, y + 2, ink, BRIGHT)
        for k in range(12, 58, 10):
            t.shade(k, 5, k + 1, 52, 1.5)
        for k in range(10, 52, 10):
            t.shade(5, k, 59, k + 1, 1.5)
    else:
        for i in range(10):
            w = int(12 + 34 * t.r.random())
            t.rect(9, 9 + i * 4, 9 + w, 11 + i * 4, ink, BRIGHT)
    t.rect(8, 55, 14, 59, "#aa3333").rect(18, 55, 24, 59, "#999990")
    return t


screen("s-green", "#0f3a1c", "#63e07d", "wave")
screen("s-amber", "#3a2408", "#f0a63a", "text")

t = tex("computer", "#7c8076").mottle(0.08, 5).bevel(0, 0, N, N)
t.disc(18, 14, 10, "#33352f").disc(46, 14, 10, "#33352f").disc(18, 14, 4, "#8a8c82").disc(
    46, 14, 4, "#8a8c82"
)
t.rect(4, 28, 60, 46, "#23251f").bevel(4, 28, 60, 46, 0.6, 1.5)
for y in range(30, 45, 3):
    for x in range(7, 58, 3):
        if t.r.random() < 0.42:
            t.rect(x, y, x + 2, y + 1, t.r.choice(["#ff5a35", "#ffb23a", "#7dff8d"]), BRIGHT)
        else:
            t.rect(x, y, x + 2, y + 1, "#4a2018")
for y in range(50, 61, 3):
    t.shade(8, y, 56, y + 1, 0.45)
t.speck(0.06)


def board(name, seed):
    t = tex(name, "#a39a78", seed=seed).mottle(0.07, 5).bevel(0, 0, N, N, 0.7, 0.5)
    y = 8
    for c in ("#a84a1a", "#33506a", "#3d6a4a", "#8e2f1f", "#a84a1a"):
        x = 3
        while x < 58:
            w = int(8 + 18 * t.r.random())
            t.rect(x, y, min(61, x + w), y + 2, c)
            x = min(61, x + w)
            t.rect(
                x - 1,
                y - 2,
                x + 4,
                y + 4,
                t.r.choice(["#ffb23a", "#ff6a45", "#8effa0", "#fff0b8"]),
                BRIGHT,
            )
            if t.r.random() < 0.5 and y < 50:
                t.rect(x + 1, y + 4, x + 3, y + 11, c)
            x += 7
        y += 11
    return t


board("board-a", 3)
board("board-b", 9)

t = tex("washer", "#a7a594").mottle(0.07, 5).bevel(0, 0, N, N)
t.rect(3, 3, 61, 14, "#4d6350").bevel(3, 3, 61, 14)
for x in (9, 17, 25):
    t.disc(x, 8.5, 3, "#b9b6a4").shade(x, 6, x + 1, 9, 0.4)
t.rect(42, 6, 57, 11, "#ffcf6a", BRIGHT)
t.disc(32, 38, 21, "#6d706a").disc(32, 38, 20, "#8f928b").disc(32, 38, 16, "#2a2d29").disc(
    32, 38, 15, "#15201f"
)
for a, c in enumerate(("#a2542a", "#4f7086", "#b5b1a0", "#a8862f", "#8e3b2a")):
    q = a * 1.25 + 0.6
    t.disc(32 + np.cos(q) * 7.5, 40 + np.sin(q) * 6.5, 5.2, c, amp=0.14)
for i in range(11):
    t.shade(24 + i, 24 + i // 3, 26 + i, 25 + i // 3, 1.7)
t.stain(8, 60, 9, "#5f3a20", 0.45).streaks(0.14, 14).speck(0.05)
t = tex("washer-side", "#8f8d7e").mottle(0.1, 5).bevel(0, 0, N, N)
for y in range(16, 40, 4):
    t.shade(12, y, 52, y + 1, 0.4).shade(12, y + 1, 52, y + 2, 1.2)
t.streaks(0.2).grime(0.35, 14).speck(0.06)

t = (
    tex("microwave", "#a9a796")
    .bevel(0, 0, N, N)
    .rect(5, 8, 44, 54, "#2a2219")
    .rect(8, 12, 41, 50, "#ff9a35", BRIGHT, 0.08)
)
t.rect(14, 34, 36, 44, "#7a3d14", BRIGHT).rect(48, 8, 60, 54, "#3b3b36").rect(
    50, 11, 58, 17, "#6dff80", BRIGHT
)
for y in range(21, 52, 7):
    t.rect(50, y, 58, y + 4, "#8b8b80")
t = tex("counter", "#8f8161").mottle(0.1, 5).rect(0, 0, N, 6, "#b9b6a4").shade(0, 5, N, 6, 0.5)
for x in (0, 32):
    t.bevel(x + 1, 9, x + 31, 62).rect(x + 13, 14, x + 19, 16, "#55534b")
t.grime(0.4, 12).speck(0.06)

# ---------------------------------------------------------- doors and windows


def door(name, c):
    t = tex(name, c).mottle(0.1, 5).bevel(0, 0, N, N).bevel(4, 4, 60, 60, 0.6, 1.4)
    t.rect(34, 10, 54, 28, "#1d2422").bevel(33, 9, 55, 29, 0.5, 1.4)
    for k in range(6):
        t.shade(37 + k, 12 + k * 2, 40 + k, 14 + k * 2, 2.4)
    t.rect(8, 32, 14, 38, "#a9a898").shade(8, 37, 14, 38, 0.5)
    t.hazard(54, 60, 6)
    return t.streaks(0.2).speck(0.06)


door("door", "#6b716a")
door("door-orange", "#99441c")
t = tex("roller", "#73756d").mottle(0.1, 5)
for y in range(0, N, 6):
    t.shade(0, y, N, y + 1, 1.35).shade(0, y + 4, N, y + 6, 0.6)
t.hazard(56, N, 8).streaks(0.3).speck(0.06)
t = tex("window-lit", "#4d504a").bevel(0, 0, N, N).rect(5, 6, 59, 58, "#ffdc93", BRIGHT, 0.05)
for x in (22, 41):
    t.rect(x, 6, x + 2, 58, "#3b3d38", SOLID)
for y in range(8, 24, 3):
    t.rect(5, y, 59, y + 1, "#d9ad60", BRIGHT)
t = tex("vent", "#5e605a").bevel(0, 0, N, N)
for y in range(6, 58, 6):
    t.rect(5, y, 59, y + 3, "#1f201d").shade(5, y + 3, 59, y + 4, 1.4)
t.speck(0.06)
t = (
    tex("sign", "#b9b29a")
    .bevel(0, 0, N, N)
    .rect(4, 4, 60, 18, "#8e2f1f")
    .lines(8, 8, 54, 2, "#d9d2ba", 4)
    .lines(8, 24, 56, 8, "#3a382f", 4)
)
t.speck(0.05)
t = tex("poster", "#b8a66e").rect(0, 0, N, 34, "#5a7f86").disc(46, 12, 7, "#d9b23f")
for x in range(N):
    y = int(24 - 8 * np.clip(np.sin(x * 0.09) * 1.7, -0.3, 1))
    t.rect(x, y, x + 1, 36, "#8a4a2a")
t.rect(6, 42, 58, 48, "#3a2c1c").lines(8, 52, 56, 3, "#5a4a30", 3).speck(0.07)

# ----------------------------------------------------------------- containers

t = tex("crate", "#8a6438").mottle(0.12, 5)
for y in range(0, N, 11):
    t.shade(0, y, N, y + 1, 0.45).shade(0, y + 1, N, y + 2, 1.2)
for i in range(N):
    t.shade(max(0, i - 4), i, i + 5, i + 1, 1.32)
    t.shade(max(0, i - 5), i, max(0, i - 4), i + 1, 0.45).shade(i + 5, i, i + 6, i + 1, 0.45)
for a in ((0, 0, N, 9), (0, 55, N, N), (0, 0, 9, N), (55, 0, N, N)):
    t.shade(*a, 1.12)
t.bevel(0, 0, N, N, 1.3, 0.5).bevel(9, 9, 55, 55, 0.5, 1.3)
for x, y in ((3, 3), (59, 3), (3, 59), (59, 59)):
    t.rivet(x, y)
t.speck(0.1)
t = (
    tex("carton", "#94744a")
    .mottle(0.08, 5)
    .rect(28, 0, 36, N, "#a88a5c")
    .rect(6, 36, 26, 54, "#c4bda2")
    .lines(8, 39, 24, 5, "#4b4638", 3)
)
t.bevel(0, 0, N, N).speck(0.07)
t = tex("shelf", "#1d1b17")
for row in range(4):
    y0 = row * 16
    x = 1
    while x < 60:
        w = int(t.r.integers(8, 15))
        h = int(t.r.integers(8, 13))
        c = t.r.choice(
            ["#94744a", "#a8a084", "#a8a084", "#4d6350", "#8a3a22", "#33475a", "#94744a"]
        )
        t.rect(x, y0 + 13 - h, min(63, x + w), y0 + 13, c, amp=0.08).bevel(
            x, y0 + 13 - h, min(63, x + w), y0 + 13
        )
        t.rect(x + 2, y0 + 7, min(62, x + w - 2), y0 + 10, "#c9c3ab")
        x += w + 1
    t.rect(0, y0 + 13, N, y0 + 16, "#6e726d").shade(0, y0 + 13, N, y0 + 14, 1.4).shade(
        0, y0 + 15, N, y0 + 16, 0.5
    )
for x in (0, 61):
    t.rect(x, 0, x + 3, N, "#5d615c")
t = tex("barrel", "#33506a").mottle(0.12, 5)
for y in (0, 20, 42, 60):
    t.shade(0, y, N, y + 2, 1.45).shade(0, y + 2, N, y + 4, 0.55)
t.rect(20, 24, 44, 40, "#c39a1f").lines(23, 27, 41, 5, "#2a241a", 2).stain(
    8, 50, 11, "#5f351a", 0.6
).streaks(0.25).speck(0.08)
t = (
    tex("barrel-top", "#3c5a74")
    .clear()
    .disc(32, 32, 31.5, "#4a6a84", SOLID)
    .disc(32, 32, 27, "#33506a")
    .disc(44, 24, 5, "#20303f")
)
t = tex("locker", "#4d6350").mottle(0.1, 5)
for x in (0, 32):
    t.bevel(x, 0, x + 32, N, 1.35, 0.5)
    for y in (8, 12, 16):
        t.shade(x + 8, y, x + 24, y + 1, 0.4)
    t.rect(x + 23, 30, x + 26, 38, "#a9a898")
t.grime(0.4, 12).speck(0.06)

# ------------------------------------------------------------------ furniture


def cloth(name, c, fold=True):
    t = tex(name, c).mottle(0.14, 5)
    if fold:
        for y in range(0, N, 9):
            t.shade(0, y, N, y + 2, 1.14).shade(0, y + 5, N, y + 7, 0.84)
    return t.speck(0.1)


cloth("c-orange", "#9c4f24")
cloth("c-blue", "#47637a")
cloth("c-mustard", "#a1812f")
cloth("c-white", "#b3ae9a")
t = tex("sofa", "#94491f").mottle(0.12, 5)
for x in (0, 32):
    t.bevel(x, 0, x + 32, 40, 1.25, 0.5)
t.shade(0, 40, N, 42, 0.4).shade(0, 42, N, N, 0.8).speck(0.1)
t = (
    tex("rug", "#47637a")
    .clear()
    .disc(32, 32, 31.5, "#3b566c", SOLID, 0.1)
    .disc(32, 32, 26, "#a9a287", amp=0.1)
)
t.disc(32, 32, 21, "#8e4522", amp=0.1).disc(32, 32, 12, "#a1812f", amp=0.1).disc(
    32, 32, 6, "#3b566c", amp=0.1
)
t = tex("wood", "#7d5a35").mottle(0.14, 5)
for y in range(0, N, 8):
    t.shade(0, y, N, y + 1, 0.55)
for y in range(N):
    t.shade(0, y, N, y + 1, 0.92 + 0.16 * t.r.random())
t.speck(0.08)

# --------------------------------------------------------------- green things

t = tex("soil", "#4a3624").mottle(0.3, 7).speck(0.2)


def leaves(name, a, b, seed):
    """A tree crown on a flat card, two cards crossed."""
    t = tex(name, a, seed=seed).clear()
    for i in range(80):
        q, r = t.r.random() * 6.3, np.sqrt(t.r.random()) * 25
        x, y = 32 + np.cos(q) * r, 31 + np.sin(q) * r * 0.86
        k = 0.55 + 0.75 * (1 - y / N) + 0.3 * t.r.random()
        c = rgb(a) * k if i % 3 else rgb(b) * k
        t.disc(
            x,
            y,
            3 + 2.5 * t.r.random(),
            "#" + "".join(f"{int(np.clip(v, 0, 255)):02x}" for v in c),
            SOLID,
            0.12,
        )
    return t


leaves("leaf-a", "#4f7a33", "#7c9a3d", 5)
leaves("leaf-b", "#3f6b4d", "#5f8f5c", 6)
t = tex("fern", "#55803a").clear()
for i in range(17):
    x0 = 32 + (i - 8) * 1.4
    lean = (i - 8) * 3.3 + t.r.random() * 3
    top = 8 + 34 * abs(i - 8) / 8 * t.r.random() + 6 * t.r.random()
    c = ["#5f8a3c", "#456e34", "#7d9c46"][i % 3]
    for k in range(60):
        f = k / 59
        y = 63 - f * (63 - top)
        x = x0 + lean * f * f
        w = 2.6 * (1 - f) + 0.7
        t.rect(int(x - w / 2), int(y), int(x + w / 2 + 1), int(y) + 1, c, SOLID, 0.12)
t = tex("shrub", "#5d6140").clear()
for _ in range(60):
    q, r = t.r.random() * 3.14, t.r.random() ** 0.6 * 27
    x, y = 32 + np.cos(q) * r, 62 - np.sin(q) * r * 0.9
    t.disc(
        x,
        y,
        2 + 2 * t.r.random(),
        t.r.choice(["#6f7148", "#54593a", "#454a30", "#80805a"]),
        SOLID,
        0.15,
    )
t = tex("trunk", "#5b4128").mottle(0.2, 6)
for x in range(0, N, 5):
    t.shade(x, 0, x + 1, N, 0.5)
t.speck(0.12)
t = (
    tex("cap", "#a6461d")
    .disc(12, 14, 6, "#c9c3ab")
    .disc(40, 10, 7, "#c9c3ab")
    .disc(28, 34, 6, "#c9c3ab")
    .disc(54, 40, 6, "#c9c3ab")
    .speck(0.08)
)
t = tex("dome", "#a09f90").clear()
t.rect(0, 0, 4, N, "#a5a494", SOLID).rect(60, 0, 64, N, "#7c7b6e", SOLID).rect(
    0, 0, N, 3, "#a5a494", SOLID
).rect(0, 61, N, 64, "#6f6e62", SOLID)
for i in range(22):
    t.rect(38 - i, 10 + i, 40 - i, 11 + i, "#c8d4cf", SOLID).rect(
        44 - i, 12 + i, 45 - i, 13 + i, "#b2c0bb", SOLID
    )

# ----------------------------------------------------------------------- water

t = tex("water", "#2b7f84").mottle(0.3, 5)
n = t.noise(4) + t.noise(8) * 0.5
t.c[(n % 0.22) < 0.05] = rgb("#7fd0c8")
t.speck(0.06)
t = tex("pool", "#4c8d92").mottle(0.12, 5).tile(8, 8, "#2f6067", 0.07).speck(0.05)
t = (
    tex("tank", "#a5a392")
    .mottle(0.1, 5)
    .rect(0, 26, N, 34, "#2e4152")
    .shade(0, 26, N, 27, 1.5)
    .seam(x=0)
    .seam(x=32)
)
t.rivets(4).rivets(58).streaks(0.25).speck(0.06)

# ---------------------------------------------------------------- tram tunnel

t = tex("platform-wall", "#9a9a8b").tile(8, 8, "#6d6d62", 0.07)
t.rect(0, 20, N, 27, "#a04517").shade(0, 20, N, 21, 1.35).shade(0, 26, N, 27, 0.5)
t.rect(0, 40, N, N, "#3e5948", amp=0.06)
for x in range(0, N, 16):
    t.shade(x, 40, x + 1, N, 0.6)
t.streaks(0.3).grime(0.5, 14).speck(0.06)
t = (
    tex("platform-edge", "#7a766a")
    .mottle(0.14, 5)
    .seam(x=0)
    .seam(x=32)
    .rect(0, 0, N, 5, "#b3922a")
    .shade(0, 5, N, 7, 0.5)
)
t.streaks(0.35).grime(0.45, 26).speck(0.08)
t = (
    tex("platform", "#77736a")
    .mottle(0.14, 5)
    .tile(32, 32, "#55524a", 0.05)
    .rect(0, 52, N, 60, "#b3922a")
    .stain(20, 20, 9, "#3b382f", 0.5)
    .speck(0.07)
)
t = (
    tex("track", "#5a5247")
    .mottle(0.25, 8)
    .speck(0.2)
    .rect(0, 26, N, 30, "#3a3934")
    .shade(0, 26, N, 27, 1.6)
    .stain(34, 50, 13, "#26231d", 0.6)
)

t = tex("tram-side", "#a7a593").mottle(0.06, 5)
t.rect(0, 0, N, 5, "#8b897a").shade(0, 4, N, 5, 0.5)
t.rect(4, 8, 60, 34, "#000000", CUT)
t.rect(3, 7, 61, 8, "#5d5b50").rect(3, 34, 61, 36, "#c2bfae").rect(3, 7, 4, 35, "#5d5b50").rect(
    60, 7, 61, 35, "#c2bfae"
)
t.rect(0, 42, N, 49, "#a04517").shade(0, 42, N, 43, 1.35).shade(0, 48, N, 49, 0.5)
t.rivets(38, 8).rivets(52, 8).rect(0, 58, N, N, "#33332e").streaks(0.2, 36).speck(0.05)
t = (
    tex("tram-end", "#99978a")
    .mottle(0.06, 5)
    .rect(8, 8, 56, 34, "#1c2624")
    .bevel(7, 7, 57, 35, 0.5, 1.4)
    .rect(0, 42, N, 49, "#a04517")
)
t.disc(12, 55, 5, "#fff2c0", BRIGHT).disc(52, 55, 5, "#fff2c0", BRIGHT)
t = tex("tram-in", "#8a9a86").mottle(0.06, 5).rect(0, 36, N, N, "#5c6b5c")
for x in (2, 34):
    t.rect(x + 4, 28, x + 26, 60, "#9c4f24" if x < 20 else "#47637a").bevel(
        x + 4, 28, x + 26, 60
    ).shade(x + 4, 44, x + 26, 46, 0.5)
t.rect(0, 0, N, 5, "#fff0c4", BRIGHT)

# --------------------------------------------------------------------- topside

t = tex("rocket", "#b0ae9e").mottle(0.08, 4).seam(x=0).seam(x=32).seam(y=0).seam(y=40)
t.rivets(3, 6).rivets(44, 6).rect(12, 12, 22, 30, "#8e2f1f").rect(40, 50, 52, 60, "#2b2a26").lines(
    42, 52, 50, 3, "#a9a898", 3
)
t.streaks(0.3).speck(0.05)
t = tex("dish", "#a9a99b").mottle(0.08, 5)
for x in range(0, N, 16):
    t.shade(x, 0, x + 1, N, 0.6).shade(x + 1, 0, x + 2, N, 1.15)
for y in range(0, N, 16):
    t.shade(0, y, N, y + 1, 0.65)
t.streaks(0.2).speck(0.05)
t = (
    tex("hut", "#8f8d80")
    .mottle(0.12, 4)
    .seam(x=0)
    .seam(x=32)
    .rect(0, 0, N, 8, "#a04517")
    .shade(0, 7, N, 8, 0.5)
    .streaks(0.3)
    .grime(0.45, 16)
    .speck(0.08)
)
t = (
    tex("tower-tank", "#7d9382")
    .mottle(0.12, 5)
    .seam(x=0)
    .seam(x=32)
    .rect(0, 24, N, 36, "#a04517")
    .rivets(4)
    .rivets(58)
)
t.streaks(0.4).stain(40, 56, 12, "#6b3d1f", 0.5).speck(0.07)
t = tex("sand", "#a08a62").mottle(0.16, 5).speck(0.12)
for _ in range(20):
    x, y = t.r.integers(0, 60, 2)
    t.shade(x, y, x + 2, y + 1, 0.65).shade(x, y - 1, x + 2, y, 1.15)
t = tex("cliff", "#8d6f52").mottle(0.22, 6)
for y in range(0, N, 1):
    t.shade(0, y, N, y + 1, 0.78 + 0.4 * t.r.random())
t.mottle(0.15, 11).speck(0.13)
t = (
    tex("road", "#5b574e")
    .mottle(0.14, 5)
    .speck(0.14)
    .rect(0, 30, 34, 34, "#a28a35")
    .stain(50, 50, 8, "#3b382f", 0.6)
)


def truck(name, c):
    t = tex(name, c).mottle(0.06, 5).clear()
    t.a[26:64, :] = SOLID
    t.a[3:26, 0:44] = SOLID
    t.rect(0, 1, 46, 4, "#a9a898", SOLID)
    for x0, x1 in ((3, 14), (16, 28), (30, 42)):
        t.rect(x0, 8, x1, 22, "#1b2423").shade(x0 + 2, 9, x0 + 5, 20, 1.9)
    t.rect(0, 36, N, 40, "#8a3a1a").shade(0, 26, N, 27, 1.35)
    t.rect(0, 54, N, 58, "#2b2b27")
    for x in (15, 29, 43):
        t.shade(x, 5, x + 1, 54, 0.55)
    t.rect(17, 30, 21, 32, "#c9c6b4").rect(31, 30, 35, 32, "#c9c6b4")
    for x in (13, 50):
        t.disc(x, 55, 10, "#22211d")
    t.a[58:, :] = CUT
    for x in (13, 50):
        t.disc(x, 55, 8.5, "#191816", SOLID, 0.12).disc(x, 55, 4.5, "#8b8b80").disc(
            x, 55, 2, "#3b3b36"
        )
    return t.stain(30, 50, 14, "#6a5a42", 0.35)


truck("truck-white", "#a5a392")
truck("truck-yellow", "#b08a24")
t = tex("truck-front", "#8f8d80").bevel(0, 0, N, N).rect(4, 20, 60, 44, "#26261f")
for x in range(8, 58, 5):
    t.rect(x, 22, x + 2, 42, "#8b8b80")
t.disc(10, 32, 6, "#fff2c0", BRIGHT).disc(54, 32, 6, "#fff2c0", BRIGHT).rect(
    0, 50, N, 58, "#3b3b36"
)
t = tex("tyre", "#1f1e1b").mottle(0.15, 6)
for x in range(0, N, 6):
    t.shade(x, 0, x + 2, N, 1.6)

# --------------------------------------------------------------------- people


def person(name, coat, legs, skin, hair, tie="#7e2a1e", glasses=False, open_coat=True):
    """One skin for a whole figure, laid out like a paper doll.

    Rows 0 to 23: head front, head side, hands. Rows 24 to 63: body front,
    body back, legs.
    """
    t = tex(name, coat).mottle(0.07, 6)
    # Head front.
    t.rect(0, 0, 20, 24, skin, amp=0.04).rect(0, 0, 20, 6, hair, amp=0.12).rect(
        0, 0, 3, 11, hair
    ).rect(17, 0, 20, 11, hair)
    t.shade(3, 9, 17, 11, 0.72)
    for x in (5, 12):
        t.rect(x, 11, x + 3, 13, "#d9d4c0").rect(x + 1, 11, x + 2, 13, "#1d1a16")
        if glasses:
            t.rect(x - 1, 10, x + 4, 11, "#1d1a16").rect(x - 1, 13, x + 4, 14, "#1d1a16").rect(
                x - 1, 10, x, 14, "#1d1a16"
            ).rect(x + 3, 10, x + 4, 14, "#1d1a16")
    t.shade(9, 12, 11, 17, 1.14).shade(9, 17, 12, 18, 0.62).rect(7, 19, 13, 20, "#6b3527").shade(
        0, 21, 20, 24, 0.7
    )
    # Head side and hair.
    t.rect(20, 0, 40, 24, skin, amp=0.04).rect(20, 0, 40, 8, hair, amp=0.12).rect(
        30, 0, 40, 17, hair, amp=0.12
    ).shade(26, 11, 28, 15, 0.65)
    t.rect(40, 0, 52, 24, hair, amp=0.14)
    # Hands and shoes.
    t.rect(52, 0, 64, 12, skin, amp=0.05).rect(52, 12, 64, 24, "#211e1a")
    # Body front.
    if open_coat:
        t.rect(9, 24, 15, 40, "#8fa0a6").rect(11, 25, 13, 40, tie)
        for i in range(15):
            t.shade(8 - i // 3, 24 + i, 9 - i // 3 + 1, 25 + i, 0.55).shade(
                15 + i // 3, 24 + i, 16 + i // 3 + 1, 25 + i, 0.55
            )
        t.shade(11, 40, 12, 64, 0.5)
        t.rect(16, 34, 21, 39, coat).bevel(16, 34, 21, 40, 0.7, 0.6).rect(17, 32, 18, 35, "#2b3f63")
    else:
        t.shade(11, 24, 12, 64, 0.5).rect(3, 40, 21, 43, "#2a2620").rect(10, 40, 14, 43, "#a9a898")
        t.rect(15, 28, 21, 32, "#c9c3ab").lines(16, 29, 20, 2, "#3a382f")
    t.shade(0, 24, 2, 64, 0.72).shade(22, 24, 24, 64, 0.72).shade(24, 24, 44, 64, 0.86).shade(
        33, 24, 34, 64, 0.6
    )
    # Legs.
    t.rect(44, 24, 64, 64, legs, amp=0.07).shade(53, 24, 55, 64, 0.6).shade(
        44, 58, 64, 64, 0.7
    ).rect(44, 60, 64, 64, "#211e1a")
    return t.speck(0.05)


person("p-doc", "#b7b4a4", "#3b3f46", "#b0825f", "#4a3722", glasses=True)
person("p-doc2", "#b7b4a4", "#4b4438", "#6e4a33", "#1c1815", tie="#33506a")
person("p-tech", "#a04e1c", "#3a352c", "#b0825f", "#2a211a", open_coat=False)
person("p-hand", "#38506a", "#2c3036", "#8a5d40", "#1c1815", open_coat=False)
person("p-dive", "#b0902a", "#37424a", "#b0825f", "#5f3b1f", open_coat=False)
person("p-kid", "#8e3a22", "#3e5270", "#b98a66", "#5f3b1f", open_coat=False)
person("p-kid2", "#3f6b4d", "#4b4438", "#7a5238", "#1c1815", open_coat=False)

# ---------------------------------------------------------------------- lamps


def bulb(name, c, frame="#8b8d86"):
    t = tex(name, frame).bevel(0, 0, N, N).rect(4, 6, 60, 58, c, BRIGHT, 0.02)
    for y in (24, 40):
        t.shade(4, y, 60, y + 2, 0.86)
    return t


bulb("l-tube", "#fff6d8")
bulb("l-warm", "#ffcf7d", "#4a3a26")
bulb("l-cool", "#d6fff0")
bulb("l-red", "#ff4a28", "#3a1f18")
bulb("l-standby", "#ff8c2e", "#33302a")
bulb("l-water", "#8ff5ea", "#3a5458")
tex("black", "#0c0c0b")

NAMES = [t.name for t in OUT]


# ---------------------------------------------------- the big ones: rock, sky


def fbm(w, h, fx, fy, seed, octaves=5, tile=True):
    """Layered noise, tiling across."""
    r = np.random.default_rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    for o in range(octaves):
        gx, gy = int(fx * 2**o), max(2, int(fy * 2**o))
        g = r.random((gy + 2, gx)).astype(np.float32)
        y, x = np.mgrid[0:h, 0:w].astype(np.float32)
        x, y = x / w * gx, y / h * gy
        xi, yi = x.astype(int), y.astype(int)
        u, v = x - xi, y - yi
        u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v)
        a = g[yi, xi % gx] * (1 - u) + g[yi, (xi + 1) % gx] * u
        b = g[yi + 1, xi % gx] * (1 - u) + g[yi + 1, (xi + 1) % gx] * u
        out += (a * (1 - v) + b * v) * amp
        total += amp
        amp *= 0.5
    return out / total


# Depth in metres, and colour. Three dark seams carry the room names.
STRATA = [
    (0.0, "#37312f"),
    (2.4, "#6f5e50"),
    (2.8, "#96754f"),
    (4.3, "#a88f66"),
    (5.0, "#7d6a4e"),
    (6.2, "#8a4c30"),
    (6.8, "#957450"),
    (7.6, "#a48c64"),
    (7.95, "#3a3431"),
    (11.0, "#6a5949"),
    (11.5, "#8c6b4b"),
    (12.8, "#a28a62"),
    (13.6, "#77694f"),
    (15.4, "#8b7352"),
    (16.6, "#9d8760"),
    (17.2, "#6f634b"),
    (18.8, "#82715a"),
    (21.6, "#978463"),
    (22.2, "#38332f"),
    (25.3, "#67594a"),
    (25.8, "#8c7a5b"),
    (27.6, "#736850"),
    (29.2, "#90805f"),
    (31.8, "#7d7258"),
]
ROCK_W, ROCK_H, ROCK_SPAN_X, ROCK_SPAN_Z = 256, 512, 24.0, 42.0


def rock():
    """The slice through the hill: 24 metres across, 42 metres down."""
    y, x = np.mgrid[0:ROCK_H, 0:ROCK_W].astype(np.float32)
    depth = y / ROCK_H * ROCK_SPAN_Z
    wob = (fbm(ROCK_W, ROCK_H, 3, 5, 4, 3) - 0.5) * 1.1 + (
        fbm(ROCK_W, ROCK_H, 20, 34, 5, 3) - 0.5
    ) * 0.6
    d = np.clip(depth + wob, 0, 41)
    idx = np.searchsorted([s[0] for s in STRATA], d, side="right") - 1
    c = np.array([rgb(s[1]) for s in STRATA])[np.clip(idx, 0, len(STRATA) - 1)]
    big = fbm(ROCK_W, ROCK_H, 8, 14, 6, 5)
    rows = np.random.default_rng(3).random((ROCK_H, 1)).astype(np.float32)
    c = c * (0.70 + 0.34 * big)[..., None] * (0.94 + 0.12 * rows)[..., None]
    # Hand-painted relief: a light edge above each crack, a dark one below.
    g = fbm(ROCK_W, ROCK_H, 16, 30, 7, 4)
    e = (g - np.roll(g, 1, 0)) * 9 + (g - np.roll(g, 1, 1)) * 5
    c *= (1 + np.clip(e * 0.62, -0.42, 0.24))[..., None]
    # The seams stay dark and calm, because words sit on them.
    dark = np.isin(
        idx, [k for k, s in enumerate(STRATA) if s[1] in ("#37312f", "#3a3431", "#38332f")]
    )
    c = np.where(dark[..., None], c * 0.72 + rgb("#2b2624") * 0.16, c)
    r = np.random.default_rng(8)
    c *= (1 + (r.random((ROCK_H, ROCK_W)) - 0.5) * 0.15)[..., None]
    for _ in range(520):
        px, py = int(r.integers(0, ROCK_W - 5)), int(r.integers(0, ROCK_H - 4))
        w, h = int(r.integers(2, 6)), int(r.integers(1, 4))
        c[py : py + h, px : px + w] *= 1.12
        c[py + h : py + h + 1, px : px + w] *= 0.6
    return np.clip(c, 0, 255)


SKY_W, SKY_H = 512, 160


def sky(mode):
    """A painted backdrop, as a box round the world would have had."""
    y, x = np.mgrid[0:SKY_H, 0:SKY_W].astype(np.float32)
    v = y / SKY_H
    stops = {
        "am": [
            (0, "#5e8aa0"),
            (0.45, "#8fb0b4"),
            (0.72, "#c9c7ad"),
            (0.9, "#e3cf9f"),
            (1, "#e8c98f"),
        ],
        "pm": [
            (0, "#4b6b86"),
            (0.4, "#86939c"),
            (0.66, "#c5a486"),
            (0.86, "#dc9a5e"),
            (1, "#e2934c"),
        ],
        "night": [
            (0, "#0c1119"),
            (0.4, "#141d2a"),
            (0.72, "#242a38"),
            (0.9, "#3a3238"),
            (1, "#4c3a34"),
        ],
    }[mode]
    c = np.stack(
        [np.interp(v, [s[0] for s in stops], [rgb(s[1])[k] for s in stops]) for k in range(3)], -1
    )
    cloud = fbm(SKY_W, SKY_H, 5, 9, 11, 5)
    band = np.clip(1 - abs(v - 0.5) / 0.42, 0, 1)
    k = np.clip((cloud - 0.5) * 4.2, 0, 1) * band
    lit = {"am": "#eddcb8", "pm": "#e9a873", "night": "#2f3746"}[mode]
    low = {"am": "#7f959b", "pm": "#6f6672", "night": "#151b26"}[mode]
    under = np.clip((np.roll(cloud, -3, 0) - cloud) * 16 + 0.5, 0, 1)
    cc = rgb(lit) * under[..., None] + rgb(low) * (1 - under[..., None])
    c = c * (1 - k[..., None] * 0.8) + cc * k[..., None] * 0.8
    r = np.random.default_rng(2)
    if mode == "night":
        for _ in range(230):
            px, py = int(r.integers(0, SKY_W)), int(SKY_H * 0.8 * r.random() ** 1.3)
            c[py, px] = rgb("#d6dbe6") * (0.35 + 0.65 * r.random()) * (1 - k[py, px])
    # Two ranks of far mesas.
    for rank, (base, amp, col) in enumerate(
        (
            (0.93, 0.13, {"am": "#a89f90", "pm": "#8f7064", "night": "#232833"}),
            (0.975, 0.1, {"am": "#94836b", "pm": "#7a5542", "night": "#1a1d25"}),
        )
    ):
        n = fbm(SKY_W, 4, 5 + rank * 3, 2, 21 + rank, 2)[1]
        m = np.clip((n - 0.43) * 9, 0, 1)
        jag = (fbm(SKY_W, 4, 60, 2, 31 + rank, 2)[1] - 0.5) * 0.02
        line = base - m * amp * (0.75 + 0.5 * fbm(SKY_W, 4, 4, 2, 41 + rank, 1)[1]) + jag
        mask = v > line[None, :]
        depth = np.clip((v - line[None, :]) / 0.12, 0, 1)
        stripe = 0.9 + 0.16 * np.random.default_rng(50 + rank).random((SKY_H, 1))
        face = rgb(col[mode]) * (1.12 - 0.3 * depth[..., None]) * stripe[..., None]
        face = face * (0.86 + 0.28 * fbm(SKY_W, SKY_H, 40, 8, 60 + rank, 3))[..., None]
        c = np.where(mask[..., None], face, c)
    c *= (1 + (r.random((SKY_H, SKY_W)) - 0.5) * 0.05)[..., None]
    # A tall window sees past the top, where the last row repeats. Keep it plain.
    c = rgb(stops[0][1]) + (c - rgb(stops[0][1])) * np.clip((y - 3) / 14, 0, 1)[..., None]
    return np.clip(c, 0, 255)


def breaker(mode):
    """The done control: a tin plate, a slot, a handle, and a lens under it.

    Five frames across. The plain handle is above, the orange one below.
    """
    sheet = np.zeros((48, 180, 4), np.uint8)
    for row, handle in enumerate(("#b4b09c", "#b0481a")):
        for f, x in enumerate((7, 9, 13, 17, 18)):
            t = (
                Tex("breaker", "#66695f" if mode == "light" else "#565a50", seed=5, w=36, h=24)
                .mottle(0.1, 4)
                .speck(0.05)
            )
            t.bevel(0, 0, 36, 24, 1.5, 0.5)
            for rx, ry in ((2, 2), (32, 2), (2, 20), (32, 20)):
                t.rivet(rx, ry)
            t.rect(6, 5, 30, 19, "#12120f").shade(6, 5, 30, 6, 0.4).shade(6, 18, 30, 19, 3.2)
            on = f >= 3
            t.rect(7, 7, 17, 17, "#ffb12e" if on else "#33240f", amp=0.02)
            if on:
                t.rect(8, 8, 12, 11, "#fff0b4", amp=0).rect(7, 16, 17, 17, "#c87a14")
            t.shade(x + 11, 6, x + 13, 19, 0.5)
            t.rect(x, 4, x + 11, 20, handle, amp=0.05).bevel(x, 4, x + 11, 20, 1.45, 0.5)
            for k in (3, 5, 7):
                t.shade(x + k, 7, x + k + 1, 17, 0.55).shade(x + k + 1, 7, x + k + 2, 17, 1.25)
            c = np.clip(t.c, 0, 255).astype(np.uint8)
            sheet[row * 24 : row * 24 + 24, f * 36 : f * 36 + 36, :3] = c
            sheet[row * 24 : row * 24 + 24, f * 36 : f * 36 + 36, 3] = 255
    return Image.fromarray(sheet)


def grain():
    """Faint grit for the page, so it is not a flat fill beside the picture."""
    t = Tex("grain", "#808080", seed=3).mottle(0.5, 7).speck(0.5)
    v = (t.c[..., 0] - 128) / 128
    out = np.zeros((N, N, 4), np.uint8)
    out[..., :3] = np.where(v > 0, 255, 0)[..., None]
    out[..., 3] = np.clip(abs(v) * 26, 0, 15)
    return Image.fromarray(out)


def palette(images, n=256):
    """One shared palette for the whole place, as Quake had."""
    px = np.concatenate([np.clip(i, 0, 255).reshape(-1, 3) for i in images]).astype(np.uint8)
    im = Image.fromarray(px.reshape(1, -1, 3)[:, :: max(1, len(px) // 400000)])
    return im.quantize(n, method=Image.Quantize.MEDIANCUT, kmeans=3)


def index(img, pal):
    im = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))
    return im.quantize(palette=pal, dither=Image.Dither.NONE).convert("RGB")


if __name__ == "__main__":
    import sys

    cols = 14
    rows = -(-len(OUT) // cols)
    s = Image.new("RGB", (cols * 68, rows * 68), (255, 0, 255))
    pal = palette([t.c for t in OUT])
    for i, t in enumerate(OUT):
        im = index(t.c, pal)
        a = np.asarray(im).copy()
        a[t.a == CUT] = (40, 60, 200)
        s.paste(Image.fromarray(a), (i % cols * 68, i // cols * 68))
    s.resize((s.width * 2, s.height * 2), Image.NEAREST).save(sys.argv[1])
    print(len(OUT), "textures")
    big = Image.new("RGB", (256 + 512, 512))
    big.paste(Image.fromarray(rock().astype(np.uint8)), (0, 0))
    for i, m in enumerate(("am", "pm", "night")):
        big.paste(Image.fromarray(sky(m).astype(np.uint8)), (256, i * 164))
    big.resize((big.width * 2, big.height * 2), Image.NEAREST).save(sys.argv[2])
