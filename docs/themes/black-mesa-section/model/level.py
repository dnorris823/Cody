"""The facility as a level: a mesa sliced open, with a room for each part of a home."""

import math
import random

from kit import Chunk, luxels
from mathutils import Vector, noise
from mathutils.geometry import tessellate_polygon
from textures import ROCK_SPAN_X, ROCK_SPAN_Z

ROOMS = {
    "control": (-17.6, -6.2, -8.2, -2.9),
    "chamber": (-4.7, 4.7, -16.3, -2.9),
    "biodome": (6.2, 17.6, -8.2, -2.9),
    "machines": (-17.6, -6.2, -16.3, -11.0),
    "coolant": (6.2, 17.6, -16.3, -11.0),
    "motorpool": (-17.6, -4.4, -30.6, -25.3),
    "bunks": (-2.9, 7.1, -30.6, -25.3),
    "archive": (8.6, 17.6, -30.6, -25.3),
}
TUNNEL = (-90.0, 90.0, -22.5, -18.1)
SHAFT = (19.3, 21.3, -18.1, 0.0)
SILO = (25.4, 32.6, -31.0, -7.5)
BAY = 6.0
SPANS = ((TUNNEL[0], SILO[0] - 0.35), (SILO[1] + 0.35, TUNNEL[1]))
DEPTH = 8.5
LIP = 0.42

ROCK, HILL = -1, -2  # The two big pictures sit outside the 64 pixel set.
CHUNKS = []
LAMPS = []  # group, kind, position, aim, colour, watts, size or cone


def chunk(name, group=None):
    c = Chunk(name, group)
    CHUNKS.append(c)
    return c


def spot(group, p, aim, colour, watts, cone=70):
    LAMPS.append((group, "SPOT", p, aim, colour, watts, cone))


def bulb(group, p, colour, watts, size=0.25):
    LAMPS.append((group, "POINT", p, None, colour, watts, size))


# ------------------------------------------------------------------- the land


def n2(x, y, s, o=0.0):
    return noise.fractal(Vector((x * s + o, y * s - o, o)), 1.0, 2.0, 4)


def sd_box(x, y, cx, cy, hx, hy, r):
    qx, qy = abs(x - cx) - hx + r, abs(y - cy) - hy + r
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def height(x, y):
    foot = -7.5 + n2(x, y, 0.03, 3) * 1.1 * min(1, max(0, (abs(x - 1) - 26) / 8 + y / 40))
    d = sd_box(x, y, 1.2, 8, 21.4, 27, 11) + n2(x, y, 0.11, 7) * 2.6 * min(1, y / 6 + 0.25)
    if d <= 0:
        return n2(x, y, 0.16, 2) * 0.22 * min(1, y / 9)
    drop = -foot
    if d < 1.6:
        t = d / 1.6
        return -drop * 0.62 * t * t * (3 - 2 * t)
    t = min(1, (d - 1.6) / 8)
    return -drop * (0.62 + 0.38 * (1 - (1 - t) ** 2))


def land():
    """A coarse grid, so the cliffs break into facets."""
    c = chunk("land", "topside")
    xs, x = [], -96.0
    while x < 98:
        xs.append(x)
        x += 2.2 if abs(x - 1) < 36 else 7
    ys, y = [], 0.0
    while y < 80:
        ys.append(y)
        y += 2.4 if y < 34 else 9
    w, h = len(xs), len(ys)
    grid = [[(x, y, height(x, y)) for x in xs] for y in ys]
    for j in range(h - 1):
        for i in range(w - 1):
            if ys[j] < 3.0 and (
                SHAFT[0] - 2.1 < xs[i] < SHAFT[1] - 0.1 or SILO[0] - 2.1 < xs[i] < SILO[1] - 0.1
            ):
                continue
            p = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
            dz = max(q[2] for q in p) - min(q[2] for q in p)
            steep = dz > 0.8
            road = -200 < xs[i] < -22 and 3.0 < ys[j] < 6.4 and not steep
            t = "cliff" if steep else "road" if road else "sand"
            if steep:
                uv = [(q[0] / 5, -q[2] / 5) for q in p]
            else:
                uv = [(q[0] / 6, q[1] / 6) for q in p]
            lm = [
                ((i + a) / (w - 1), (j + b) / (h - 1)) for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))
            ]
            for tri in ((0, 1, 2), (0, 2, 3)):
                c.poly(
                    t,
                    [p[k] for k in tri],
                    [uv[k] for k in tri],
                    [lm[k] for k in tri],
                    ("land", w, h),
                )
    return c


def rect(r, g=0.0, cut=0.0):
    x0, x1, z0, z1 = r[0] - g, r[1] + g, r[2] - g, r[3] + g
    if cut:
        return [(x0, z0), (x1, z0), (x1, z1 - cut), (x1 - cut, z1), (x0 + cut, z1), (x0, z1 - cut)]
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def slice_face():
    from shapely.geometry import Polygon

    c = chunk("slice")
    pts, x = [], -96.0
    while x <= 97:
        pts.append((x, height(x, 0)))
        x += 2.2 if abs(x - 1) < 36 else 7
    solid = Polygon([*pts, (97, -60), (-96, -60)])
    holes = [rect(r, LIP, 1.6 if k == "chamber" else 0) for k, r in ROOMS.items()]
    holes += [rect((a, b, TUNNEL[2], TUNNEL[3]), LIP) for a, b in SPANS]
    holes += [rect((r[0], r[1], r[2], 4.0), LIP * 0.8) for r in (SHAFT, SILO)]
    for h in holes:
        solid = solid.difference(Polygon(h))
    x0, z0, w, h = -60.0, -44.0, 124.0, 46.0
    for g in getattr(solid, "geoms", [solid]):
        loops = [list(g.exterior.coords)[:-1], *[list(q.coords)[:-1] for q in g.interiors]]
        flat = [p for loop in loops for p in loop]
        for tri in tessellate_polygon([[Vector((a, b, 0)) for a, b in loop] for loop in loops]):
            t = [flat[k] for k in tri]
            if (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) < (t[2][0] - t[0][0]) * (
                t[1][1] - t[0][1]
            ):
                t.reverse()  # Face the camera, and so the sun.
            lm = [(min(1, max(0, (a - x0) / w)), min(1, max(0, (b - z0) / h))) for a, b in t]
            uv = [(a / ROCK_SPAN_X, -b / ROCK_SPAN_Z) for a, b in t]
            c.poly(ROCK, [(a, 0.0, b) for a, b in t], uv, lm, ("slice", 192, 72))


def lip(c, r, cut=0.0, tex="lip"):
    """The concrete edge of a room, a little proud of the rock."""
    o, i = rect(r, LIP, cut), rect(r, 0, cut * 0.8)
    n = len(o)
    for k in range(n):
        j = (k + 1) % n
        a, b, d, e = o[k], o[j], i[j], i[k]
        length = math.dist(a, b)
        uv = [(0, 1), (length / 3, 1), (length / 3, 0.88), (0, 0.88)]
        c.poly(
            tex,
            [(p[0], -0.16, p[1]) for p in (a, b, d, e)],
            uv,
            [(0, 0), (1, 0), (1, 1), (0, 1)],
            (luxels(length), 1),
        )
        # The inner edge, which catches the room's own light.
        c.poly(
            tex,
            [(e[0], -0.16, e[1]), (d[0], -0.16, d[1]), (d[0], 0.5, d[1]), (e[0], 0.5, e[1])],
            uv,
            [(0, 0), (1, 0), (1, 1), (0, 1)],
            (luxels(length), 1),
        )


# ---------------------------------------------------------------------- rooms


def shell(c, r, wall, floor, depth=DEPTH, ceil="ceiling"):
    x0, x1, z0, z1 = r
    h = z1 - z0
    lip(c, r)
    u = (x1 - x0) / h
    c.quad(
        wall,
        (x0, depth, z0),
        (x1, depth, z0),
        (x1, depth, z1),
        (x0, depth, z1),
        (0, 0, round(u), 1),
    )
    c.quad(wall, (x0, 0, z0), (x0, depth, z0), (x0, depth, z1), (x0, 0, z1), (0, 0, depth / h, 1))
    c.quad(wall, (x1, depth, z0), (x1, 0, z0), (x1, 0, z1), (x1, depth, z1), (0, 0, depth / h, 1))
    c.quad(
        floor,
        (x0, 0, z0),
        (x1, 0, z0),
        (x1, depth, z0),
        (x0, depth, z0),
        (0, 0, (x1 - x0) / 4, depth / 4),
    )
    c.quad(
        ceil,
        (x0, depth, z1),
        (x1, depth, z1),
        (x1, 0, z1),
        (x0, 0, z1),
        (0, 0, (x1 - x0) / 5, depth / 5),
    )


def tube(c, x, y, z, w=1.9, tex="l-tube", glow="#fff2cf", d=0.42, watts=1.0):
    """A strip light in a tin box."""
    c.box(
        {"f": "m-white", "l": "m-white", "r": "m-white", "d": tex},
        x - w / 2,
        x + w / 2,
        y,
        y + d,
        z,
        z + 0.16,
        "flrd",
        tile=3,
    )
    c.glow(x, y, z - 0.05, w * 1.15, glow, 0.5)
    bulb(c.group, (x, y + d / 2, z - 0.45), glow, 150 * watts, 0.35)


def door(c, x, y, z, tex="door"):
    c.box("m-dark", x - 0.72, x + 0.72, y - 0.12, y, z, z + 2.45, "flrt", tile=3)
    c.box(tex, x - 0.6, x + 0.6, y - 0.17, y - 0.1, z, z + 2.3, "f", fit=True)


def standby(c, x, y, z):
    c.box(
        {"f": "l-standby", "*": "m-dark"},
        x - 0.14,
        x + 0.14,
        y - 0.12,
        y,
        z,
        z + 0.24,
        "flrtd",
        fit=True,
    )
    c.glow(x, y - 0.2, z + 0.12, 0.9, "#ff8c2e", 0.55)
    bulb("standby", (x, y - 0.5, z), "#ff8a34", 26)


def control():
    c = chunk("control", "control")
    r = ROOMS["control"]
    x0, x1, z0, z1 = r
    shell(c, r, "w-green", "f-green")
    for x in (x0 + 2.0, x0 + 5.7, x0 + 9.4):
        for y in (2.4, 5.6):
            tube(c, x, y, z1 - 0.5)
    b0, b1, w = x0 + 2.6, z0 + 1.75, 3.1
    c.box("m-dark", b0 - 0.15, b0 + w * 2 + 0.15, 8.2, 8.45, b1 - 0.15, b1 + 2.85, "flrt")
    for i, t in enumerate(("board-a", "board-b")):
        c.box(t, b0 + i * w, b0 + (i + 1) * w, 8.15, 8.2, b1, b1 + 2.7, "f", fit=True)
    c.box("computer", x1 - 1.5, x1 - 0.1, 5.6, 8.3, z0, z0 + 2.4, "flrt", fit=True)
    c.box("computer", x1 - 1.4, x1 - 0.1, 2.9, 5.2, z0, z0 + 2.2, "flrt", fit=True)
    c.box("f-plate", x0 + 1.2, x1 - 2.1, 2.5, 4.8, z0, z0 + 0.35, "flrt")
    for row, (y, lift, xs) in enumerate(
        ((5.9, 0.0, (2.9, 5.0, 7.1)), (3.4, 0.35, (2.7, 4.9, 7.1)))
    ):
        for i, dx in enumerate(xs):
            cx, z = x0 + dx, z0 + lift
            c.box(
                {"f": "console", "*": "m-green"},
                cx - 0.85,
                cx + 0.85,
                y,
                y + 0.7,
                z,
                z + 0.85,
                "flrt",
                fit=True,
            )
            s = ("s-green", "s-amber")[(i + row) % 2]
            for q in (-0.42, 0.42):
                c.box(
                    {"f": s, "*": "m-dark"},
                    cx + q - 0.38,
                    cx + q + 0.38,
                    y + 0.3,
                    y + 0.75,
                    z + 0.85,
                    z + 1.45,
                    "flrt",
                    fit=True,
                )
            c.glow(cx, y + 0.2, z + 1.15, 1.5, "#7dffa0" if s == "s-green" else "#ffb04a", 0.22)
            c.box("c-orange", cx - 0.25, cx + 0.25, y - 0.95, y - 0.5, z + 0.42, z + 0.52, "flrt")
            c.box("c-orange", cx - 0.25, cx + 0.25, y - 1.0, y - 0.93, z + 0.5, z + 1.05, "flrtb")
            c.prism("m-steel", (cx, y - 0.72, z), (cx, y - 0.72, z + 0.42), 0.05, seg=4)
    sx = x1 - 2.5
    c.box("sofa", sx - 1.15, sx + 1.15, 1.1, 1.9, z0 + 0.1, z0 + 0.48, "flrt", fit=True)
    c.box("sofa", sx - 1.15, sx + 1.15, 0.85, 1.12, z0 + 0.1, z0 + 0.95, "flrt", fit=True)
    for q in (-1, 1):
        c.box(
            "sofa", sx + q * 1.2 - 0.14, sx + q * 1.2 + 0.14, 0.85, 1.9, z0 + 0.1, z0 + 0.7, "flrt"
        )
    door(c, x0 + 1.1, 8.5, z0)
    c.box("poster", x0 + 0.02, x0 + 0.05, 2.0, 3.6, z0 + 2.0, z0 + 3.7, "r", fit=True)
    c.man("p-doc", x0 + 4.0, 5.0, z0, turn=2.7, arm=1)
    c.man("p-doc2", x0 + 6.1, 2.7, z0 + 0.35, turn=0.5)
    standby(c, x0 + 2.2, 8.5, z1 - 1.1)


def chamber():
    c = chunk("chamber", "chamber")
    r = ROOMS["chamber"]
    x0, x1, z0, z1 = r
    D, cut, mid = 11.0, 1.3, z0 + 6.3
    lip(c, r, 1.6)
    for a, b, t in ((z0, mid, "w-chamber-lo"), (mid, z1 - cut, "w-chamber")):
        k = (b - a) / 6.3
        c.quad(t, (x0, D, a), (x1, D, a), (x1, D, b), (x0, D, b), (0, 0, 2, k))
        c.quad(t, (x0, 0, a), (x0, D, a), (x0, D, b), (x0, 0, b), (0, 0, 2, k))
        c.quad(t, (x1, D, a), (x1, 0, a), (x1, 0, b), (x1, D, b), (0, 0, 2, k))
    c.quad(
        "w-chamber",
        (x0, D, z1 - cut),
        (x1, D, z1 - cut),
        (x1 - cut, D, z1),
        (x0 + cut, D, z1),
        (0, 0.8, 2, 1),
    )
    for q, a in ((1, x0), (-1, x1)):
        c.quad(
            "m-dark",
            (a, 0, z1 - cut),
            (a, D, z1 - cut),
            (a + q * cut, D, z1),
            (a + q * cut, 0, z1),
            (0, 0, 3, 0.5),
        )
    c.quad(
        "concrete-dark",
        (x0 + cut, D, z1),
        (x1 - cut, D, z1),
        (x1 - cut, 0, z1),
        (x0 + cut, 0, z1),
        (0, 0, 2, 3),
    )
    c.quad("f-grey", (x0, 0, z0), (x1, 0, z0), (x1, D, z0), (x0, D, z0), (0, 0, 2.4, 2.8))
    cy = 5.4
    # The pad, the pedestal, and what waits above it.
    c.prism(
        "concrete",
        (0, cy, z0),
        (0, cy, z0 + 0.35),
        3.5,
        seg=12,
        wrap=(6, 0.2),
        caps={"hi": 1, "tex": "f-pad"},
        turn=0.26,
    )
    c.prism(
        "ring",
        (0, cy, z0 + 0.35),
        (0, cy, z0 + 0.85),
        1.35,
        1.0,
        seg=8,
        wrap=(3, 1),
        caps={"hi": 1, "tex": "m-steel"},
    )
    c.prism(
        "hazard",
        (0, cy, z0 + 0.85),
        (0, cy, z0 + 1.05),
        0.75,
        seg=8,
        wrap=(3, 0.3),
        caps={"hi": 1, "tex": "m-dark"},
    )
    c.prism("m-steel", (0, cy, z0 + 1.05), (0, cy, z0 + 1.35), 0.42, 0.26, seg=6, caps="hi")
    for d, h, ra, rb, t in (
        (0, 1.2, 2.1, 2.1, "ring"),
        (1.2, 0.4, 2.4, 2.4, "m-orange"),
        (1.6, 0.8, 1.9, 1.75, "ring"),
        (2.4, 0.25, 2.1, 2.1, "m-dark"),
        (2.65, 0.9, 1.5, 1.35, "capacitor"),
        (3.55, 0.25, 1.65, 1.65, "m-dark"),
        (3.8, 0.5, 1.05, 0.95, "ring"),
        (4.3, 0.8, 0.8, 0.22, "m-steel"),
    ):
        c.prism(
            t,
            (0, cy, z1 - d - h),
            (0, cy, z1 - d),
            rb,
            ra,
            seg=12,
            wrap=(6, 1 if h > 0.5 else 0.4),
            caps={"lo": 1, "tex": "m-dark"},
        )
    for a in (205, 335, 90):
        px, py = math.cos(math.radians(a)) * 2.5, cy + math.sin(math.radians(a)) * 2.5
        c.prism("m-steel", (px, py, z0 + 3.1), (px, py, z1 - 1.3), 0.12, seg=4, wrap=(1, 4))
        c.box(
            "m-orange",
            px - 0.36,
            px + 0.36,
            py - 0.36,
            py + 0.36,
            z0 + 4.6,
            z0 + 5.8,
            "flrtd",
            tile=2.4,
        )
        c.prism(
            "capacitor", (px, py, z0 + 3.2), (px, py, z0 + 4.6), 0.32, seg=6, wrap=(2, 1), caps="lo"
        )
        c.prism("m-dark", (px, py, z0 + 2.75), (px, py, z0 + 3.2), 0.08, 0.28, seg=6)
    for a, b, p, q in (
        (x0, x0 + 1.15, 0.2, D),
        (x1 - 1.15, x1, 0.2, D),
        (x0 + 1.15, x1 - 1.15, D - 1.3, D),
    ):
        c.box(
            {"f": "hazard", "t": "f-plate", "d": "grate", "*": "m-dark"},
            a,
            b,
            p,
            q,
            mid - 0.14,
            mid,
            "flrtd",
            tile=3,
        )
    c.rail(
        [
            (x0 + 1.12, 0.3, mid),
            (x0 + 1.12, D - 1.3, mid),
            (x1 - 1.12, D - 1.3, mid),
            (x1 - 1.12, 0.3, mid),
        ]
    )
    for i in range(3):
        c.box(
            "window-lit",
            -2.1 + i * 1.4,
            -0.7 + i * 1.4,
            D - 0.2,
            D - 0.1,
            mid + 0.9,
            mid + 2.4,
            "f",
            fit=True,
        )
    c.glow(0, D - 0.4, mid + 1.6, 5.0, "#ffd590", 0.35)
    c.card("ladder", x0 + 1.7, D - 1.5, z0, 0.6, 6.3)
    for q in (-1, 1):
        for y in (1.4, 5.0, 8.6):
            x = q * (x1 - 0.6)
            c.box(
                {"d": "l-cool", "*": "m-dark"},
                x - 0.32,
                x + 0.32,
                y,
                y + 0.5,
                z1 - 1.95,
                z1 - 1.65,
                "flrd",
                fit=True,
            )
            c.glow(x, y, z1 - 2.05, 1.3, "#dcfff0", 0.7)
            spot("chamber", (x, y + 0.2, z1 - 2.1), (q * 2.2, y + 0.4, z0), "#dcffee", 1500, 62)
            c.box(
                {"d": "l-warm", "*": "m-dark"},
                x - 0.2,
                x + 0.2,
                y,
                y + 0.3,
                mid - 0.3,
                mid - 0.14,
                "flrd",
                fit=True,
            )
            bulb("chamber", (x - q * 0.2, y, mid - 0.7), "#ffcf86", 60)
    spot("chamber", (0, cy - 1.5, z1 - 3.0), (0, cy, z0), "#e8fff2", 1400, 58)
    # The counter, and a microwave nobody should touch.
    c.box(
        {"f": "counter", "*": "m-white"},
        x1 - 1.15,
        x1 - 0.1,
        0.5,
        2.5,
        z0,
        z0 + 0.9,
        "flt",
        fit=True,
    )
    c.box(
        {"f": "microwave", "*": "m-white"},
        x1 - 0.95,
        x1 - 0.2,
        0.8,
        1.4,
        z0 + 0.9,
        z0 + 1.36,
        "flt",
        fit=True,
    )
    c.glow(x1 - 0.62, 0.7, z0 + 1.13, 1.0, "#ffa044", 0.5)
    c.man("p-tech", -2.6, 1.6, z0, turn=-0.5, arm=1, coat=False)
    c.man("p-doc2", x0 + 0.6, 3.0, mid, turn=1.1)
    standby(c, x0 + 1.9, D, z0 + 4.6)
    standby(c, x1 - 1.9, D, z0 + 4.6)
    bulb("beam", (0, cy - 0.6, z0 + 2.2), "#7dff4a", 900, 0.4)
    bulb("beam", (0, cy - 0.6, z0 + 5.4), "#7dff4a", 900, 0.4)


def biodome():
    c = chunk("biodome", "biodome")
    r = ROOMS["biodome"]
    x0, x1, z0, z1 = r
    rnd = random.Random(12)
    shell(c, r, "w-beige", "f-tan")
    cx, cy, R = (x0 + x1) / 2 + 0.8, 4.6, 3.6
    b = z0 + 0.55
    c.prism(
        "concrete",
        (cx, cy, z0),
        (cx, cy, b),
        R + 0.18,
        seg=12,
        wrap=(6, 0.3),
        caps={"hi": 1, "tex": "soil"},
        turn=0.26,
    )
    # The dome: flat panes in a painted frame, front and back.
    rings = [(R, 0.0), (R * 0.93, 1.35), (R * 0.68, 2.6), (R * 0.3, 3.45)]
    seg = 12
    for (ra, ha), (rb, hb) in zip(rings, rings[1:]):
        for i in range(seg):
            a0, a1 = 2 * math.pi * i / seg + 0.26, 2 * math.pi * (i + 1) / seg + 0.26
            c.quad(
                "dome",
                *[
                    (cx + math.cos(a) * q, cy + math.sin(a) * q, b + h)
                    for a, q, h in ((a0, ra, ha), (a1, ra, ha), (a1, rb, hb), (a0, rb, hb))
                ],
            )
    for x, y, h, w, t in (
        (-1.5, 0.5, 2.3, 2.3, "leaf-a"),
        (1.4, 0.9, 2.7, 2.1, "leaf-b"),
        (0.1, 1.8, 2.1, 2.0, "leaf-a"),
    ):
        c.prism(
            "trunk", (cx + x, cy + y, b), (cx + x + 0.08, cy + y, b + h - 0.9), 0.13, 0.08, seg=4
        )
        c.tree(t, cx + x, cy + y, b + h - 1.7, w, 1.9)
    for _ in range(26):
        a, q = rnd.random() * 6.3, math.sqrt(rnd.random()) * (R - 0.8)
        s = 0.7 + rnd.random() * 0.6
        c.tree("fern", cx + math.cos(a) * q, cy + math.sin(a) * q, b, s, s * 0.95)
    for x, y, h in ((-0.3, -2.1, 0.55), (0.25, -2.4, 0.38), (-0.75, -2.3, 0.32)):
        c.prism("c-white", (cx + x, cy + y, b), (cx + x, cy + y, b + h), 0.07, seg=4)
        c.prism(
            "cap",
            (cx + x, cy + y, b + h - 0.02),
            (cx + x, cy + y, b + h + 0.18),
            0.24,
            0.07,
            seg=6,
            caps="hi",
        )
    for x in (-1.6, 0, 1.6):
        c.prism(
            "m-dark",
            (cx + x, cy, b + 2.75),
            (cx + x, cy, b + 2.95),
            0.34,
            0.14,
            seg=6,
            caps={"lo": 1, "tex": "l-tube"},
        )
        c.glow(cx + x, cy - 0.3, b + 2.72, 1.5, "#ffeab0", 0.6)
        spot("biodome", (cx + x, cy, b + 2.6), (cx + x * 1.2, cy - 0.3, b), "#ffeeb8", 420, 110)
    tube(c, x0 + 1.6, 2.4, z1 - 0.5)
    tube(c, x0 + 1.6, 6.0, z1 - 0.5)
    c.box("wood", x0 + 0.2, x0 + 2.2, 7.6, 8.4, z0 + 0.75, z0 + 0.9, "flrt")
    for i in range(3):
        c.prism(
            "m-orange",
            (x0 + 0.55 + i * 0.62, 7.95, z0 + 0.9),
            (x0 + 0.55 + i * 0.62, 7.95, z0 + 1.15),
            0.13,
            0.17,
            seg=6,
        )
        c.tree("fern", x0 + 0.55 + i * 0.62, 7.95, z0 + 1.1, 0.6, 0.55)
    for x, y, z, s, t, q in (
        (0.95, 1.3, 0, 0.62, "crate", 0.2),
        (0.98, 1.36, 0.62, 0.5, "m-orange", -0.2),
        (1.0, 1.4, 1.12, 0.38, "m-yellow", 0.3),
    ):
        c.box(
            t, x0 + x - s / 2, x0 + x + s / 2, y, y + s, z0 + z, z0 + z + s, "flrt", fit=True, rot=q
        )
    door(c, x0 + 2.95, 8.5, z0, "door-orange")
    c.man("p-kid", x0 + 2.2, 2.4, z0, 1.1, 0.8, 1, False)
    c.man("p-doc", x0 + 1.7, 4.3, z0, turn=0.8)
    standby(c, x1 - 1.4, 8.5, z1 - 1.1)


def machines():
    c = chunk("machines", "machines")
    r = ROOMS["machines"]
    x0, x1, z0, z1 = r
    shell(c, r, "w-tan", "f-red")
    for x in (x0 + 2.0, x0 + 5.7, x0 + 9.4):
        for y in (1.9, 4.2):
            tube(c, x, y, z1 - 0.5)
    for i in range(4):
        cx = x0 + 1.65 + i * 2.7
        c.box(
            {"f": "washer", "*": "washer-side"},
            cx - 1.22,
            cx + 1.22,
            5.4,
            8.0,
            z0 + 0.12,
            z0 + 2.95,
            "flrt",
            fit=True,
        )
        c.box("m-dark", cx - 1.22, cx + 1.22, 5.5, 8.0, z0, z0 + 0.12, "flr")
        c.glow(cx + 0.72, 5.3, z0 + 2.58, 0.7, "#ffcf6a", 0.5)
        c.prism("pipe", (cx, 6.9, z0 + 2.95), (cx, 6.9, z1 - 0.7), 0.24, seg=6)
    c.prism("m-steel", (x0, 6.9, z1 - 0.75), (x1, 6.9, z1 - 0.75), 0.42, seg=8, wrap=(2, 5))
    c.pipe("m-orange", [(x0, 8.2, z0 + 3.6), (x1, 8.2, z0 + 3.6)], 0.1)
    c.pipe("m-navy", [(x0, 8.2, z0 + 3.3), (x1, 8.2, z0 + 3.3)], 0.1)
    for cx, t, a in ((x0 + 2.4, "c-white", 0.25), (x1 - 3.0, "c-blue", -0.2)):
        c.box(
            "m-steel", cx - 0.75, cx + 0.75, 1.8, 2.7, z0 + 0.22, z0 + 0.95, "flrt", rot=a, tile=2
        )
        c.box(t, cx - 0.62, cx + 0.62, 1.9, 2.6, z0 + 0.95, z0 + 1.3, "flrt", rot=a, tile=1.4)
        for sx in (-0.6, 0.6):
            c.box(
                "black",
                cx + sx - 0.1,
                cx + sx + 0.1,
                1.95,
                2.05,
                z0,
                z0 + 0.2,
                "flr",
                rot=a,
                at=(cx, 2.25, z0),
            )
    c.box({"r": "vent"}, x0 - 0.01, x0 + 0.02, 2.2, 3.4, z0 + 2.6, z0 + 3.7, "r", fit=True)
    c.man("p-hand", x0 + 4.4, 3.9, z0, turn=2.7, arm=-1, coat=False)
    c.man("p-doc", x1 - 1.5, 3.2, z0, turn=-0.8)
    for x in (x0 + 0.7, x1 - 0.7):
        standby(c, x, 8.5, z1 - 1.5)


def coolant():
    c = chunk("coolant", "coolant")
    r = ROOMS["coolant"]
    x0, x1, z0, z1 = r
    lip(c, r)
    deck, D = z0 + 2.3, DEPTH
    a, b = x0 + 1.9, x1 - 2.6
    h = z1 - z0
    for p in (
        ("w-tile", (x0, D, z0), (x1, D, z0), (x1, D, z1), (x0, D, z1), (0, 0, 2, 1)),
        ("w-tile", (x0, 0, z0), (x0, D, z0), (x0, D, z1), (x0, 0, z1), (0, 0, D / h, 1)),
        ("w-tile", (x1, D, z0), (x1, 0, z0), (x1, 0, z1), (x1, D, z1), (0, 0, D / h, 1)),
        ("ceiling", (x0, D, z1), (x1, D, z1), (x1, 0, z1), (x0, 0, z1), (0, 0, 2, 1.6)),
        ("pool", (a, 0, z0), (b, 0, z0), (b, 6.6, z0), (a, 6.6, z0), (0, 0, 2, 2)),
        ("pool", (a, 6.6, z0), (b, 6.6, z0), (b, 6.6, deck), (a, 6.6, deck), (0, 0, 3, 1)),
    ):
        c.quad(*p)
    for p, q in ((x0, a), (b, x1)):
        c.box({"f": "m-navy", "t": "f-white", "*": "pool"}, p, q, 0.05, D, z0, deck, "flrt")
    c.box({"t": "f-white"}, a, b, 6.6, D, z0, deck, "t")
    for q in (a, b):
        c.box("hazard", q - 0.12, q + 0.12, 0.02, 6.6, deck, deck + 0.05, "ft", tile=3)
    for i in range(3):
        x = a + 1.1 + i * (b - a - 2.2) / 2
        c.box("l-water", x - 0.35, x + 0.35, 6.5, 6.58, z0 + 0.5, z0 + 1.2, "f", fit=True)
        c.glow(x, 6.3, z0 + 0.85, 2.0, "#7ff2ea", 0.6)
        bulb("coolant", (x, 5.7, z0 + 0.9), "#63e8e2", 160, 0.5)
    for i in range(4):
        x = a + 0.95 + i * (b - a - 1.9) / 3
        c.prism(
            "tank",
            (x, 3.7, z0),
            (x, 3.7, z0 + 1.5),
            0.36,
            seg=6,
            wrap=(2, 0.6),
            caps={"hi": 1, "tex": "m-orange"},
        )
    c.rail(
        [
            (a - 0.05, 0.3, deck),
            (a - 0.05, 6.6, deck),
            (b + 0.05, 6.6, deck),
            (b + 0.05, 0.3, deck),
        ],
        0.95,
    )
    c.card("ladder", a + 0.5, 6.5, z0 + 0.4, 0.55, 2.9)
    for y in (3.4, 6.4):
        c.prism("tank", (x1 - 1.2, y, deck), (x1 - 1.2, y, z1 - 0.7), 0.92, seg=8, wrap=(4, 1))
        c.prism(
            "m-white",
            (x1 - 1.2, y, z1 - 0.7),
            (x1 - 1.2, y, z1 - 0.35),
            0.92,
            0.4,
            seg=8,
            wrap=(3, 0.3),
        )
    c.pipe(
        "m-navy",
        [(x1 - 2.1, 3.2, deck + 0.6), (b - 0.6, 3.2, deck + 0.6), (b - 0.6, 3.2, deck - 0.9)],
        0.15,
    )
    c.pipe("pipe", [(x0, 8.1, z1 - 0.7), (x1 - 1.2, 8.1, z1 - 0.7)], 0.2)
    c.pipe("m-navy", [(x0 + 0.6, 8.1, deck), (x0 + 0.6, 8.1, z1 - 0.7)], 0.2)
    c.prism("m-red", (x0 + 0.6, 7.7, deck + 1.2), (x0 + 0.6, 7.8, deck + 1.2), 0.32, seg=8)
    # A shower, because it is also the bathroom.
    c.pipe(
        "m-steel",
        [(x0 + 0.08, 3.0, deck + 0.9), (x0 + 0.08, 3.0, deck + 2.2), (x0 + 0.7, 3.0, deck + 2.2)],
        0.05,
        4,
    )
    c.prism("m-steel", (x0 + 0.7, 3.0, deck + 2.05), (x0 + 0.7, 3.0, deck + 2.2), 0.18, 0.06, seg=6)
    for x in (x0 + 2.4, x0 + 5.7, x0 + 9.0):
        tube(c, x, 3.6, z1 - 0.4, tex="l-cool", glow="#d6fff2")
    c.man("p-dive", x0 + 1.0, 4.9, deck, turn=-0.9, arm=1, coat=False)
    for x in (x0 + 2.0, x1 - 2.7):
        standby(c, x, D, z1 - 1.1)
    w = chunk("water", "coolant")
    top = deck - 0.28
    w.quad("water", (a, 0.12, top), (b, 0.12, top), (b, 6.58, top), (a, 6.58, top), (0, 0, 2, 2))
    w.quad("water", (a, 0.1, z0), (b, 0.1, z0), (b, 0.1, top), (a, 0.1, top), (0, 0, 2, 0.6))


def truck(c, x, y, z, tex):
    w, h, d = 4.5, 2.25, 1.9
    c.quad(tex, (x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y, z + h), (x - w / 2, y, z + h))
    m = "m-white" if tex == "truck-white" else "m-yellow"
    hood, cab, nose = z + h * 0.6, x + w * 0.2, x + w / 2
    c.quad(
        m,
        (x - w / 2, y, z + h * 0.97),
        (cab, y, z + h * 0.97),
        (cab, y + d, z + h * 0.97),
        (x - w / 2, y + d, z + h * 0.97),
        (0, 0, 1, 0.6),
    )
    c.quad(
        m,
        (cab, y, hood),
        (nose, y, hood),
        (nose, y + d, hood),
        (cab, y + d, hood),
        (0, 0, 0.5, 0.6),
    )
    c.quad(
        "tram-end",
        (cab, y, hood),
        (cab, y + d, hood),
        (cab, y + d, z + h * 0.97),
        (cab, y, z + h * 0.97),
        (0.12, 0.12, 0.88, 0.5),
    )
    c.quad(
        "truck-front",
        (nose, y, z + 0.32),
        (nose, y + d, z + 0.32),
        (nose, y + d, hood),
        (nose, y, hood),
    )
    c.quad(
        m,
        (x - w / 2, y + d, z + 0.32),
        (x - w / 2, y, z + 0.32),
        (x - w / 2, y, z + h * 0.97),
        (x - w / 2, y + d, z + h * 0.97),
        (0, 0, 0.6, 0.6),
    )
    c.quad(
        "black",
        (x - w / 2, y + d, z),
        (x + w / 2, y + d, z),
        (x + w / 2, y + d, z + 0.6),
        (x - w / 2, y + d, z + 0.6),
    )
    for wx in (x - w * 0.3, x + w * 0.28):
        c.prism(
            "tyre", (wx, y - 0.06, z + 0.36), (wx, y + 0.24, z + 0.36), 0.36, seg=8, wrap=(3, 1)
        )


def motorpool():
    c = chunk("motorpool", "motorpool")
    r = ROOMS["motorpool"]
    x0, x1, z0, z1 = r
    shell(c, r, "w-green", "f-grey")
    for x in (x0 + 2.4, x0 + 6.6, x0 + 10.8):
        for y in (2.0, 5.6):
            tube(c, x, y, z1 - 0.45, 2.3)
    c.box("roller", x0 + 1.0, x0 + 5.4, 8.3, 8.45, z0, z0 + 3.6, "f", fit=True)
    c.box("hazard", x0 + 0.8, x0 + 5.6, 8.25, 8.45, z0 + 3.6, z0 + 3.9, "flrt")
    truck(c, x0 + 3.5, 2.9, z0, "truck-white")
    truck(c, x0 + 9.2, 4.7, z0 + 1.0, "truck-yellow")
    for dx in (-1.4, 1.4):
        c.box("m-dark", x0 + 9.2 + dx - 0.2, x0 + 9.2 + dx + 0.2, 5.4, 5.9, z0, z0 + 1.35, "flr")
    c.box("m-red", x0 + 6.9, x0 + 11.5, 5.2, 6.1, z0 + 1.2, z0 + 1.38, "flrt")
    c.box("m-yellow", x0, x1, 2.6, 2.95, z1 - 0.95, z1 - 0.55, "ftd")
    c.box("m-dark", x0 + 6.0, x0 + 7.0, 2.3, 3.2, z1 - 1.25, z1 - 0.9, "flrd")
    c.box("black", x0 + 6.47, x0 + 6.52, 2.7, 2.75, z1 - 2.5, z1 - 1.2, "flr")
    c.box("m-orange", x0 + 6.35, x0 + 6.64, 2.62, 2.85, z1 - 2.75, z1 - 2.45, "flrtd")
    c.box(
        {"f": "counter", "t": "wood", "*": "m-red"},
        x1 - 2.9,
        x1 - 0.1,
        7.4,
        8.4,
        z0,
        z0 + 0.92,
        "flrt",
        fit=True,
    )
    c.box("sign", x1 - 2.6, x1 - 1.3, 8.4, 8.47, z0 + 1.7, z0 + 3.0, "f", fit=True)
    for i in range(3):
        c.prism(
            "tyre",
            (x0 + 0.75, 1.3, z0 + i * 0.27),
            (x0 + 0.75, 1.3, z0 + 0.26 + i * 0.27),
            0.45,
            seg=8,
            wrap=(4, 1),
            caps={"hi": 1, "tex": "tyre"},
        )
    for x, y in ((0.65, 1.2), (1.4, 1.75), (2.1, 1.15)):
        c.prism(
            "barrel",
            (x1 - x, y, z0),
            (x1 - x, y, z0 + 0.98),
            0.34,
            seg=8,
            wrap=(2, 1),
            caps={"hi": 1, "tex": "barrel-top"},
        )
    c.man("p-tech", x0 + 6.75, 3.6, z0, turn=-0.5, arm=1, coat=False)
    standby(c, x0 + 0.5, 8.5, z1 - 1.3)
    standby(c, x1 - 0.6, 8.5, z1 - 1.3)


def bunks():
    c = chunk("bunks", "bunks")
    r = ROOMS["bunks"]
    x0, x1, z0, z1 = r
    shell(c, r, "w-blue", "f-tan")
    cl = ["c-orange", "c-blue", "c-mustard", "c-blue", "c-mustard", "c-orange"]
    for i in range(3):
        cx = x0 + 1.6 + i * 2.75
        for lv in range(2):
            z = z0 + 0.42 + lv * 1.65
            c.box("m-white", cx - 1.1, cx + 1.1, 6.5, 8.3, z - 0.14, z, "flrtd", tile=2)
            c.box("c-white", cx - 1.05, cx + 1.05, 6.55, 8.25, z, z + 0.2, "flrt", tile=1.4)
            c.box(
                cl[i * 2 + lv], cx - 0.42, cx + 1.06, 6.5, 8.27, z + 0.05, z + 0.3, "flrt", tile=1.4
            )
            c.box("c-white", cx - 1.0, cx - 0.5, 6.9, 8.0, z + 0.2, z + 0.36, "flrt", tile=1.4)
            c.box(
                {"f": "l-warm", "d": "l-warm", "*": "m-dark"},
                cx - 0.9,
                cx - 0.55,
                8.25,
                8.45,
                z + 0.85,
                z + 1.05,
                "flrtd",
                fit=True,
            )
            c.glow(cx - 0.72, 8.1, z + 0.95, 1.5, "#ffc46c", 0.65)
            bulb("bunks", (cx - 0.72, 7.7, z + 0.85), "#ffb860", 85, 0.15)
        for sx in (-1.12, 1.12):
            c.box(
                "m-steel", cx + sx - 0.05, cx + sx + 0.05, 6.45, 6.55, z0, z0 + 2.9, "flr", tile=2
            )
        c.card("ladder", cx + 0.72, 6.42, z0, 0.42, 2.8)
    for i in range(3):
        y = 1.0 + i * 1.5
        c.box(
            {"l": "locker", "f": "m-green", "*": "m-green"},
            x1 - 0.8,
            x1 - 0.05,
            y,
            y + 1.45,
            z0,
            z0 + 2.2,
            "flt",
            fit=True,
        )
    c.quad(
        "rug",
        (x0 + 2.9, 2.2, z0 + 0.02),
        (x0 + 5.9, 2.2, z0 + 0.02),
        (x0 + 5.9, 5.2, z0 + 0.02),
        (x0 + 2.9, 5.2, z0 + 0.02),
    )
    rnd = random.Random(3)
    for _ in range(9):
        x, y, s = x0 + 3.7 + rnd.random() * 1.4, 3.1 + rnd.random() * 1.0, 0.1 + rnd.random() * 0.06
        c.box(
            rnd.choice(["m-red", "m-yellow", "m-navy", "m-green", "crate"]),
            x - s,
            x + s,
            y - s,
            y + s,
            z0 + 0.02,
            z0 + 0.02 + s * 2,
            "flrt",
            fit=True,
            rot=rnd.random(),
        )
    c.box({"t": "wood", "*": "wood"}, x0 + 0.2, x0 + 1.8, 2.0, 3.0, z0 + 0.72, z0 + 0.84, "flrt")
    for sx in (0.28, 1.72):
        c.box("wood", x0 + sx - 0.05, x0 + sx + 0.05, 2.05, 2.95, z0, z0 + 0.72, "flr")
    c.prism("m-dark", (x0 + 0.6, 2.7, z0 + 0.84), (x0 + 0.6, 2.7, z0 + 1.2), 0.04, seg=4)
    c.prism("l-warm", (x0 + 0.6, 2.7, z0 + 1.15), (x0 + 0.6, 2.7, z0 + 1.42), 0.22, 0.12, seg=6)
    c.glow(x0 + 0.6, 2.4, z0 + 1.3, 1.7, "#ffc46c", 0.7)
    bulb("bunks", (x0 + 0.75, 2.2, z0 + 1.55), "#ffbd66", 150, 0.15)
    c.box("poster", x0 + 0.02, x0 + 0.05, 4.2, 5.8, z0 + 1.9, z0 + 3.6, "r", fit=True)
    tube(c, x0 + 3.2, 3.4, z1 - 0.45, 2.2, "l-warm", "#ffcf86", watts=0.7)
    tube(c, x0 + 7.4, 3.4, z1 - 0.45, 2.2, "l-warm", "#ffcf86", watts=0.7)
    c.man("p-kid", x0 + 3.3, 2.9, z0 + 0.02, 1.15, 0.7, 0, False)
    c.man("p-kid2", x0 + 5.5, 3.2, z0 + 0.02, 0.98, -0.9, -1, False)
    standby(c, x0 + 0.5, 8.5, z1 - 1.0)


def archive():
    c = chunk("archive", "archive")
    r = ROOMS["archive"]
    x0, x1, z0, z1 = r
    shell(c, r, "w-beige", "f-green")
    for x in (x0 + 2.2, x0 + 6.6):
        for y in (1.7, 4.4):
            tube(c, x, y, z1 - 0.45, 2.1)
    for a, b, y, h in ((x0 + 0.2, x1 - 0.2, 7.5, 4.6), (x0 + 0.2, x0 + 5.0, 5.0, 3.7)):
        c.box({"f": "shelf", "*": "m-grey"}, a, b, y, y + 0.85, z0, z0 + h, "flrt", tile=3.7)
    cx = x1 - 1.8
    c.box("crate", cx - 0.8, cx + 0.8, 2.2, 3.8, z0, z0 + 1.6, "flrt", fit=True, rot=0.15)
    c.box(
        "crate", cx - 0.55, cx + 0.55, 2.45, 3.55, z0 + 1.6, z0 + 2.7, "flrt", fit=True, rot=-0.22
    )
    c.box("crate", cx - 2.2, cx - 1.1, 3.6, 4.7, z0, z0 + 1.1, "flrt", fit=True, rot=-0.1)
    c.card("ladder", x0 + 1.6, 4.75, z0, 0.6, 3.6)
    c.box("m-steel", x0 + 2.7, x0 + 3.6, 1.6, 2.2, z0 + 0.2, z0 + 0.28, "flrt")
    c.box("carton", x0 + 2.78, x0 + 3.52, 1.65, 2.15, z0 + 0.28, z0 + 0.92, "flrt", fit=True)
    c.box("carton", x0 + 2.95, x0 + 3.45, 1.7, 2.1, z0 + 0.92, z0 + 1.32, "flrt", fit=True, rot=0.2)
    for sx in (2.85, 3.45):
        c.box("black", x0 + sx - 0.1, x0 + sx + 0.1, 1.6, 1.7, z0, z0 + 0.2, "flr")
    c.man("p-doc2", x0 + 2.2, 1.9, z0, turn=1.4, arm=-1)
    standby(c, x1 - 0.6, 7.4, z1 - 0.9)


def tunnel():
    c = chunk("tunnel", "tunnel")
    z0, z1, D = TUNNEL[2], TUNNEL[3], 6.2
    for s0, s1 in SPANS:
        for i in range(-15, 16):
            x = i * BAY
            a, b = max(s0, x - BAY / 2), min(s1, x + BAY / 2)
            if b - a < 0.1:
                continue
            u = (b - a) / BAY * 1.5
            c.quad(
                "platform-wall",
                (a, D, z0 + 0.95),
                (b, D, z0 + 0.95),
                (b, D, z1),
                (a, D, z1),
                (0, 0, u, 1),
            )
            c.quad(
                "platform",
                (a, 3.5, z0 + 0.95),
                (b, 3.5, z0 + 0.95),
                (b, D, z0 + 0.95),
                (a, D, z0 + 0.95),
                (0, 1, u, 0),
            )
            c.quad(
                "platform-edge",
                (a, 3.5, z0),
                (b, 3.5, z0),
                (b, 3.5, z0 + 0.95),
                (a, 3.5, z0 + 0.95),
                (0, 0, u * 1.5, 1),
            )
            c.quad("track", (a, 0, z0), (b, 0, z0), (b, 3.5, z0), (a, 3.5, z0), (0, 0, u, 1))
            open_top = (
                SHAFT[0] - 0.4 < x + 2 and x - 2 < SHAFT[1] + 0.4 and x > 0 and abs(x - 20) < 4
            )
            if not open_top:
                c.quad(
                    "concrete-dark", (a, D, z1), (b, D, z1), (b, 0, z1), (a, 0, z1), (0, 0, u, 1.4)
                )
            # The edges of the cut, above and below.
            for za, zb in ((z0 - LIP, z0), (z1, z1 + LIP)):
                if za == z1 and open_top:
                    continue
                c.quad(
                    "lip",
                    (a, -0.16, za),
                    (b, -0.16, za),
                    (b, -0.16, zb),
                    (a, -0.16, zb),
                    (a / 3, 0.88, b / 3, 1),
                )
            c.box({"d": "m-dark", "f": "m-grey"}, a, b, 1.5, 2.0, z1 - 0.5, z1 - 0.12, "fd")
            if x - BAY / 2 > s0 and x + BAY / 2 < s1:
                e = x + BAY / 2
                c.box("concrete", e - 0.32, e + 0.32, 5.4, D, z0 + 0.95, z1, "flr")
                c.box(
                    {"d": "l-tube", "*": "m-dark"},
                    x - 1.5,
                    x + 1.5,
                    4.5,
                    4.95,
                    z1 - 0.3,
                    z1 - 0.12,
                    "fd",
                    fit=True,
                )
                c.glow(x, 4.5, z1 - 0.35, 2.4, "#fff0c8", 0.5)
                bulb("tunnel", (x, 4.3, z1 - 0.8), "#ffedc4", 170, 0.4)
                c.box("wood", x - 0.95, x + 0.95, 5.45, 5.95, z0 + 1.38, z0 + 1.48, "flrt")
                for q in (-0.75, 0.75):
                    c.box(
                        "m-dark", x + q - 0.06, x + q + 0.06, 5.5, 5.9, z0 + 0.95, z0 + 1.38, "flr"
                    )
                if i % 3 == 0:
                    c.box("sign", x + 1.5, x + 2.4, D - 0.06, D, z0 + 1.6, z0 + 2.6, "f", fit=True)
        for e in (s0, s1):
            if abs(e) < 60:
                c.quad("concrete", (e, 0, z0), (e, D, z0), (e, D, z1), (e, 0, z1))


def shaft():
    c = chunk("shaft", "standby")
    x0, x1, z0, z1 = SHAFT
    D = 2.6
    n = (z1 - z0) / 4
    c.quad("concrete-dark", (x0, D, z0), (x1, D, z0), (x1, D, z1), (x0, D, z1), (0, 0, 0.5, n))
    c.quad("concrete-dark", (x0, 0, z0), (x0, D, z0), (x0, D, z1), (x0, 0, z1), (0, 0, 0.6, n))
    c.quad("concrete-dark", (x1, D, z0), (x1, 0, z0), (x1, 0, z1), (x1, D, z1), (0, 0, 0.6, n))
    for a in (x0 - 0.33, x1):
        c.box("lip", a, a + 0.33, -0.16, 0.3, z0, z1, "flr", tile=3)
    c.quad(
        "ladder",
        (x0 + 0.7, D - 0.1, z0),
        (x0 + 1.3, D - 0.1, z0),
        (x0 + 1.3, D - 0.1, z1),
        (x0 + 0.7, D - 0.1, z1),
        (0, 0, 1, 12),
    )
    z = z0 + 1.3
    while z < z1 - 1:
        c.box("m-dark", x0, x1, 2.2, 2.45, z, z + 0.12, "ftd")
        standby(c, x1 - 0.3, 2.3, z + 0.5)
        z += 3.6
    c.box(
        {"f": "steelwork", "l": "steelwork", "r": "steelwork", "t": "m-yellow"},
        x0 + 0.25,
        x1 - 0.25,
        0.6,
        2.1,
        z1 - 2.7,
        z1 - 0.3,
        "flrt",
        fit=True,
    )
    c.box("m-orange", x0 + 0.25, x1 - 0.25, 0.6, 2.1, z1 - 2.85, z1 - 2.7, "ft")
    for q in (0.8, 1.2):
        c.box("black", x0 + q - 0.03, x0 + q + 0.03, 1.3, 1.36, z1 - 0.3, z1 + 3.0, "flr")
    for x in (x0 - 0.35, x1 + 0.1):
        c.quad(
            "steelwork",
            (x, 0.2, z1),
            (x + 0.3, 0.2, z1),
            (x + 0.3, 0.2, z1 + 3.0),
            (x, 0.2, z1 + 3.0),
            (0, 0, 1, 5),
        )
        c.quad(
            "steelwork",
            (x, 3.0, z1),
            (x + 0.3, 3.0, z1),
            (x + 0.3, 3.0, z1 + 3.0),
            (x, 3.0, z1 + 3.0),
            (0, 0, 1, 5),
        )
    c.box("m-grey", x0 - 0.5, x1 + 0.5, -0.02, 3.3, z1 + 3.0, z1 + 3.35, "flrtd")
    cx = (x0 + x1) / 2
    c.prism(
        "m-orange",
        (cx, 1.2, z1 + 3.85),
        (cx, 1.6, z1 + 3.85),
        0.6,
        seg=8,
        caps={"lo": 1, "tex": "m-orange"},
        back=True,
    )


def silo():
    c = chunk("silo", "silo")
    x0, x1, z0, z1 = SILO
    cx, R = (x0 + x1) / 2, (x1 - x0) / 2
    seg = 8
    for i in range(seg):
        a, b = math.pi * i / seg, math.pi * (i + 1) / seg
        p, q = [(cx - math.cos(t) * R, math.sin(t) * R * 0.95) for t in (a, b)]
        c.quad("concrete", (*p, z0), (*q, z0), (*q, z1), (*p, z1), (0, 0, 0.5, (z1 - z0) / 4))
    c.quad("f-plate", (x0, 0, z0), (x1, 0, z0), (x1, R, z0), (x0, R, z0), (0, 0, 2, 1))
    for a in (x0 - 0.33, x1):
        c.box("lip", a, a + 0.33, -0.16, 0.3, z0 - 0.4, z1 + 0.2, "flrt", tile=3)
    c.box("lip", x0 - 0.33, x1 + 0.33, -0.16, 0.3, z0 - 0.4, z0, "ft", tile=3)
    for z in (z0 + 5.2, z0 + 10.6, z0 + 16.0):
        for i in range(seg):
            a, b = math.pi * i / seg, math.pi * (i + 1) / seg
            o = [(cx - math.cos(t) * R, math.sin(t) * R * 0.95) for t in (a, b)]
            n = [(cx - math.cos(t) * (R - 1.0), math.sin(t) * (R - 1.0) * 0.95) for t in (a, b)]
            c.quad("grate", (*n[0], z), (*n[1], z), (*o[1], z), (*o[0], z), (0, 0, 1, 1))
            c.quad(
                "hazard",
                (*n[0], z - 0.14),
                (*n[1], z - 0.14),
                (*n[1], z),
                (*n[0], z),
                (0, 0, 0.6, 0.1),
            )
            c.quad("rail", (*n[0], z), (*n[1], z), (*n[1], z + 1.0), (*n[0], z + 1.0), (0, 0, 1, 1))
    ry, b = 1.7, z0 + 2.6
    c.prism("m-dark", (cx, ry, b - 1.0), (cx, ry, b), 0.8, 0.5, seg=8, caps="lo")
    c.prism("rocket", (cx, ry, b), (cx, ry, b + 5.6), 1.2, seg=10, wrap=(3, 1.5))
    c.prism("rocket", (cx, ry, b + 5.6), (cx, ry, b + 11.4), 1.2, seg=10, wrap=(3, 1.5))
    for z, h, t in ((1.6, 0.9, "m-orange"), (5.4, 0.35, "black"), (8.8, 0.35, "m-orange")):
        c.prism(t, (cx, ry, b + z), (cx, ry, b + z + h), 1.225, seg=10, wrap=(4, 0.3))
    c.prism("rocket", (cx, ry, b + 11.4), (cx, ry, b + 12.6), 1.2, 0.85, seg=10, wrap=(3, 0.4))
    c.prism("m-orange", (cx, ry, b + 12.6), (cx, ry, b + 14.7), 0.85, 0.08, seg=10, wrap=(3, 0.6))
    for q in (-1, 1):
        c.poly(
            "m-orange",
            [
                (cx + q * 1.1, ry, b - 0.7),
                (cx + q * 2.1, ry, b - 0.7),
                (cx + q * 2.0, ry, b + 0.4),
                (cx + q * 1.1, ry, b + 1.7),
            ],
            [(0, 1), (0.4, 1), (0.4, 0.6), (0, 0)],
        )
    c.poly(
        "m-orange",
        [
            (cx - 0.05, ry - 1.9, b - 0.7),
            (cx + 0.05, ry - 1.9, b - 0.7),
            (cx + 0.05, ry - 1.1, b + 1.6),
            (cx - 0.05, ry - 1.1, b + 1.6),
        ],
        [(0, 1), (0.1, 1), (0.1, 0), (0, 0)],
    )
    gx = x1 - 1.0
    for y in (1.9, 2.9):
        c.quad(
            "lattice",
            (gx - 0.55, y, z0),
            (gx + 0.55, y, z0),
            (gx + 0.55, y, z1 + 1.6),
            (gx - 0.55, y, z1 + 1.6),
            (0, 0, 1, 11),
        )
    for z in (b + 4.2, b + 9.6):
        c.box(
            {"t": "f-plate", "*": "hazard"},
            cx + 1.15,
            gx - 0.5,
            1.5,
            2.2,
            z,
            z + 0.14,
            "flrtd",
            tile=3,
        )
    for z in (z0 + 4.4, z0 + 9.8, z0 + 15.2, z0 + 21.2):
        for a in (0.55, 1.3, 1.85, 2.6):
            p = (cx + math.cos(a) * (R - 0.3), math.sin(a) * (R - 0.45), z)
            c.box(
                {"f": "l-tube", "*": "m-dark"},
                p[0] - 0.16,
                p[0] + 0.16,
                p[1] - 0.12,
                p[1] + 0.1,
                z - 0.16,
                z + 0.16,
                "flrtd",
                fit=True,
            )
            c.glow(p[0], p[1] - 0.25, z, 1.7, "#fff0cc", 0.8)
            bulb("silo", (p[0], p[1] - 0.6, z - 0.2), "#ffeec6", 210, 0.2)
    for q, x in ((-1, x0 - 0.9), (1, x1 + 0.9)):
        a, d = min(x, x + q * 3.2), max(x, x + q * 3.2)
        c.box(
            {"f": "hazard", "t": "m-grey", "*": "m-grey"},
            a,
            d,
            0.1,
            R + 0.4,
            z1 + 0.1,
            z1 + 0.45,
            "flrt",
            tile=3,
        )
    c.man("p-tech", x0 - 1.9, 1.0, z1 + 0.45, turn=0.6, arm=1, coat=False)


def topside():
    c = chunk("topside", "topside")
    rnd = random.Random(21)
    dx, dy = -11.5, 7.5
    c.prism(
        "concrete",
        (dx, dy, -0.2),
        (dx, dy, 0.6),
        1.9,
        1.7,
        seg=8,
        wrap=(4, 0.3),
        caps={"hi": 1, "tex": "concrete"},
    )
    c.prism("m-white", (dx, dy, 0.6), (dx, dy, 3.0), 0.8, 0.6, seg=6, wrap=(2, 1))
    axis = Vector((0.443, -0.382, 0.788)).normalized()
    base = Vector((dx, dy, 3.0))
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    rows, seg, R = 3, 12, 4.0

    def at(i, j):
        q, a = R * i / rows, 2 * math.pi * j / seg
        return tuple(base + axis * (0.3 + q * q * 0.09) + (u * math.cos(a) + v * math.sin(a)) * q)

    for i in range(rows):
        for j in range(seg):
            c.quad(
                "dish",
                at(i, j),
                at(i, j + 1),
                at(i + 1, j + 1),
                at(i + 1, j),
                (j / 3, i / 2, (j + 1) / 3, (i + 1) / 2),
            )
    f = base + axis * 3.1
    for j in (0, 4, 8):
        c.prism("m-steel", at(rows, j), tuple(f), 0.07, seg=3, back=True)
    c.prism("m-orange", tuple(f), tuple(f - axis * 0.6), 0.26, 0.32, seg=6, caps="lo", back=True)
    c.box("m-grey", dx - 0.8, dx + 0.8, dy - 0.8, dy + 0.8, 2.5, 3.3, "flrt")
    hx = 1.5
    c.box(
        {"f": "hut", "t": "concrete", "*": "hut"},
        hx - 3.4,
        hx + 3.4,
        2.2,
        7.0,
        0,
        2.5,
        "flrt",
        tile=2.5,
    )
    c.box("lip", hx - 3.7, hx + 3.7, 1.8, 7.3, 2.5, 2.8, "flrt")
    for x in (hx - 2.4, hx - 0.4):
        c.box("window-lit", x - 0.62, x + 0.62, 2.1, 2.18, 0.95, 1.85, "f", fit=True)
        c.glow(x, 1.9, 1.4, 2.6, "#ffd48c", 0.6)
        spot("topside", (x, 2.0, 1.5), (x, -1.2, -0.5), "#ffcf86", 260, 110)
    door(c, hx + 2.2, 2.2, 0, "door-orange")
    c.box("m-grey", hx - 1.6, hx + 0.4, 4.0, 5.8, 2.8, 3.6, "flrt")
    c.box("vent", hx - 1.4, hx + 0.2, 3.95, 4.0, 2.9, 3.5, "f", fit=True)
    c.prism("pipe", (hx + 1.8, 5.0, 2.8), (hx + 1.8, 5.0, 3.9), 0.3, seg=6)
    # The mast is four pictures of steelwork.
    mx, my, mh = 9.6, 9.0, 12.5
    for q in range(2):
        a = 0.5 + q * math.pi / 2
        ex, ey = math.cos(a), math.sin(a)
        for i in range(3):
            za, zb = mh * i / 3, mh * (i + 1) / 3
            ra, rb = 0.85 - 0.75 * za / mh, 0.85 - 0.75 * zb / mh
            c.quad(
                "lattice",
                (mx - ex * ra, my - ey * ra, za),
                (mx + ex * ra, my + ey * ra, za),
                (mx + ex * rb, my + ey * rb, zb),
                (mx - ex * rb, my - ey * rb, zb),
                (0, 0, 1, 2),
            )
    c.box("l-red", mx - 0.16, mx + 0.16, my - 0.2, my, mh, mh + 0.32, "flrt", fit=True)
    c.glow(mx, my - 0.4, mh + 0.15, 2.2, "#ff4a28", 1.0)
    wx, wy = 14.8, 12.0
    for q in range(4):
        a = q * math.pi / 2 + 0.7
        c.prism(
            "m-steel",
            (wx + math.cos(a) * 1.6, wy + math.sin(a) * 1.6, 0),
            (wx + math.cos(a) * 1.2, wy + math.sin(a) * 1.2, 4.2),
            0.1,
            seg=4,
            wrap=(1, 2),
            back=True,
        )
    c.prism("pipe", (wx, wy, 0), (wx, wy, 4.2), 0.2, seg=4)
    c.prism(
        "tower-tank",
        (wx, wy, 4.2),
        (wx, wy, 6.6),
        1.8,
        seg=10,
        wrap=(4, 1),
        caps={"lo": 1, "tex": "m-dark"},
    )
    c.prism("m-green", (wx, wy, 6.6), (wx, wy, 7.4), 1.95, 0.12, seg=10, wrap=(4, 0.5))
    for x in (-17.5, -5.2, 6.6, 17.5):
        c.box("m-dark", x - 0.06, x + 0.06, 2.0, 2.12, 0, 2.8, "flr")
        c.box(
            {"d": "l-warm", "*": "m-dark"},
            x - 0.22,
            x + 0.22,
            1.2,
            2.1,
            2.75,
            2.92,
            "flrtd",
            fit=True,
        )
        c.glow(x, 1.4, 2.7, 1.8, "#ffcf86", 0.9)
        spot("topside", (x, 1.5, 2.7), (x, 1.6, 0), "#ffc877", 520, 118)
    c.quad(
        "fence", (11.0, 2.0, 0), (17.0, 2.0, 0), (17.0, 2.0, 1.3), (11.0, 2.0, 1.3), (0, 0, 4, 1)
    )
    for i in range(3):
        c.box("soil", 11.5 + i * 1.8, 12.8 + i * 1.8, 2.7, 5.6, 0, 0.22, "flrt")
        for j in range(4):
            c.tree("fern", 12.15 + i * 1.8, 3.1 + j * 0.7, 0.15, 0.85, 0.75)
    c.man("p-hand", 10.4, 1.5, 0, turn=0.6, arm=1, coat=False)
    c.man("p-doc", -7.4, 2.4, 0, turn=-0.4)
    for px, py in ((-32, 14), (-42, 44), (-58, 92)):
        g = height(px, py)
        c.quad(
            "steelwork",
            (px - 1.1, py, g),
            (px + 1.1, py, g),
            (px + 0.3, py, g + 9.5),
            (px - 0.3, py, g + 9.5),
            (0, 0, 1, 5),
        )
        for z, w in ((9.3, 2.4), (7.7, 3.1)):
            c.box("m-steel", px - w, px + w, py, py + 0.16, g + z, g + z + 0.18, "flrt")
        c.box("l-red", px - 0.2, px + 0.2, py - 0.2, py, g + 9.6, g + 9.95, "f", fit=True)
        c.glow(px, py - 0.4, g + 9.8, 2.4, "#ff4a28", 0.8)
    truck(c, -33.5, 3.9, -7.45, "truck-white")
    c.glow(-31.0, 3.8, -6.4, 2.6, "#fff0c0", 1.0)
    spot("topside", (-31.1, 4.8, -6.4), (-24, 4.8, -7.6), "#fff0c0", 1600, 60)
    for _ in range(230):
        x, y = rnd.uniform(-70, 74), rnd.uniform(0.8, 85)
        z = height(x, y)
        if (
            (z > -1 and y < 14)
            or -7 < z < -1
            or (SILO[0] - 5 < x < SILO[1] + 5 and y < 7)
            or (2.6 < y < 7 and x < -22)
        ):
            continue
        s = rnd.uniform(0.9, 2.0)
        c.card("shrub", x, y, z - 0.1, s, s * 0.7)


def tram():
    c = chunk("tram", "tram")
    z0, z1 = TUNNEL[2], TUNNEL[3]
    y0, y1, a, b = 0.7, 2.8, -3.9, 3.9
    f, t = z0 + 0.55, z0 + 3.15
    c.quad("tram-in", (a, y1, f + 0.8), (b, y1, f + 0.8), (b, y1, t), (a, y1, t), (0, 0, 3, 1))
    c.quad(
        "f-green",
        (a, y0, f + 0.8),
        (b, y0, f + 0.8),
        (b, y1, f + 0.8),
        (a, y1, f + 0.8),
        (0, 0, 2, 0.6),
    )
    for x, turn, s, arm in (
        (a + 1.5, 0.4, "p-doc", 0),
        (b - 2.3, -0.5, "p-hand", 1),
        (0.3, 2.0, "p-doc2", 0),
    ):
        c.man(s, x, 2.0, f + 0.8, 1.72, turn, arm, s != "p-hand")
    c.quad("tram-side", (a, y0, f), (b, y0, f), (b, y0, t), (a, y0, t), (0, 0, 4, 1))
    c.quad("tram-end", (b, y0, f), (b, y1, f), (b, y1, t), (b, y0, t))
    c.quad("tram-end", (a, y1, f), (a, y0, f), (a, y0, t), (a, y1, t))
    c.quad("m-white", (a, y0, t), (b, y0, t), (b, y1, t), (a, y1, t), (0, 0, 3, 0.8))
    c.quad("m-dark", (a, y1, f), (b, y1, f), (b, y0, f), (a, y0, f), (0, 0, 3, 0.8))
    for x in (-2.4, 2.4):
        c.box("m-dark", x - 0.42, x + 0.42, 1.4, 2.1, t, z1 - 0.5, "flrt", tile=2)
        for q in (-0.24, 0.24):
            c.prism(
                "m-steel",
                (x + q, 1.3, z1 - 0.38),
                (x + q, 1.5, z1 - 0.38),
                0.18,
                seg=6,
                caps={"lo": 1, "tex": "m-steel"},
            )
    c.glow(b + 0.15, 1.4, f + 0.35, 1.9, "#fff2c4", 1.0)
    c.glow(a - 0.1, 1.4, f + 0.35, 1.0, "#ff4a28", 0.6)
    for x in (-2.6, 0, 2.6):
        bulb("tram", (x, 1.6, t - 0.35), "#fff0c4", 70, 0.3)


def build():
    slice_face()
    land()
    for f in (
        topside,
        control,
        chamber,
        biodome,
        machines,
        coolant,
        motorpool,
        bunks,
        archive,
        tunnel,
        shaft,
        silo,
        tram,
    ):
        f()
    return CHUNKS
