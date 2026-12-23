"""Brushes, cards and figures: the few shapes a 1998 level was made from.

x runs right, z runs up, y runs into the hill. The hill is sliced at y = 0 and
the camera always looks along +y, so faces that point away are never made.
One unit is one metre.
"""

import math

from textures import NAMES, N

LUXEL = 0.46  # Sixteen Quake units, near enough.
TILE = 4.0  # A texture covers four metres unless told otherwise.


def luxels(length):
    """Samples along an edge. Small faces get one, so they shade flat."""
    return 1 if length < 0.8 else min(200, max(2, round(length / LUXEL) + 1))


class Chunk:
    """Part of the level that is drawn, and lit, together."""

    def __init__(self, name, group=None):
        self.name = name
        self.group = group
        self.faces = []
        self.sprites = []
        self.move = None

    def poly(self, tex, pts, uvs, lm=None, size=None):
        """One flat face. `lm` places each corner in the face's own lightmap."""
        if self.move:
            pts = [self.move(p) for p in pts]
        if lm is None:
            lm = [(0, 0), (1, 0), (1, 1), (0, 1)][: len(pts)]
            size = (luxels(math.dist(pts[0], pts[1])), luxels(math.dist(pts[1], pts[2])))
        self.faces.append((NAMES.index(tex) if isinstance(tex, str) else tex, pts, uvs, lm, size))

    def quad(self, tex, bl, br, tr, tl, uv=(0, 0, 1, 1)):
        u0, v0, u1, v1 = uv
        self.poly(tex, [bl, br, tr, tl], [(u0, v1), (u1, v1), (u1, v0), (u0, v0)])

    def box(
        self,
        tex,
        x0,
        x1,
        y0,
        y1,
        z0,
        z1,
        sides="flrt",
        fit=False,
        tile=TILE,
        rot=0.0,
        tilt=0.0,
        at=None,
        uv=None,
    ):
        """An axis box. `tex` is one name, or a name for each side."""
        t = tex if isinstance(tex, dict) else dict.fromkeys("flrtd", tex)
        c, s = math.cos(rot), math.sin(rot)
        ct, st = math.cos(tilt), math.sin(tilt)
        ox, oy, oz = at or ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)

        def m(x, y, z):
            if not rot and not tilt:
                return (x, y, z)
            x, y, z = x - ox, y - oy, z - oz
            y, z = y * ct - z * st, y * st + z * ct
            return (x * c - y * s + ox, x * s + y * c + oy, z + oz)

        def span(w, h, a=0.0):
            if uv:
                return uv
            return (0, 0, 1, 1) if fit else (a / tile, 1 - h / tile, (a + w) / tile, 1)

        w, d, h = x1 - x0, y1 - y0, z1 - z0
        for side in sides:
            k = t.get(side, t.get("*", t.get("f")))
            if side == "f":
                self.quad(
                    k, m(x0, y0, z0), m(x1, y0, z0), m(x1, y0, z1), m(x0, y0, z1), span(w, h, x0)
                )
            elif side == "l":
                self.quad(k, m(x0, y1, z0), m(x0, y0, z0), m(x0, y0, z1), m(x0, y1, z1), span(d, h))
            elif side == "r":
                self.quad(k, m(x1, y0, z0), m(x1, y1, z0), m(x1, y1, z1), m(x1, y0, z1), span(d, h))
            elif side == "t":
                self.quad(
                    k, m(x0, y0, z1), m(x1, y0, z1), m(x1, y1, z1), m(x0, y1, z1), span(w, d, x0)
                )
            elif side == "d":
                self.quad(
                    k, m(x0, y1, z0), m(x1, y1, z0), m(x1, y0, z0), m(x0, y0, z0), span(w, d, x0)
                )
            elif side == "b":
                self.quad(k, m(x1, y1, z0), m(x0, y1, z0), m(x0, y1, z1), m(x1, y1, z1), span(w, h))

    def prism(self, tex, a, b, r, r2=None, seg=8, wrap=(1, 1), caps=None, turn=0.0, back=False):
        """A faceted cylinder or cone, from point a to point b."""
        r2 = r if r2 is None else r2
        ax = [b[i] - a[i] for i in range(3)]
        n = math.sqrt(sum(q * q for q in ax)) or 1
        w = [q / n for q in ax]
        t = (0, 1, 0) if abs(w[1]) < 0.9 else (1, 0, 0)
        u = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]]
        k = math.sqrt(sum(q * q for q in u))
        u = [q / k for q in u]
        v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]

        def ring(p, rr):
            return [
                tuple(p[j] + rr * (u[j] * math.cos(q) + v[j] * math.sin(q)) for j in range(3))
                for q in (2 * math.pi * i / seg + turn for i in range(seg))
            ]

        lo, hi = ring(a, r), ring(b, r2)
        mid = [(a[j] + b[j]) / 2 for j in range(3)]
        for i in range(seg):
            j = (i + 1) % seg
            my = (lo[i][1] + lo[j][1] + hi[i][1] + hi[j][1]) / 4
            if my > mid[1] + 0.25 * max(r, r2) and not back and not self.move:
                continue  # Points away from the camera.
            u0, u1 = i / seg * wrap[0], (i + 1) / seg * wrap[0]
            self.quad(tex, lo[i], lo[j], hi[j], hi[i], (u0, 0, u1, wrap[1]))
        if caps:
            for pts, on in ((lo, "lo" in caps), (hi, "hi" in caps)):
                if on:
                    p, rr = (a, r) if pts is lo else (b, r2)
                    uv = [
                        (
                            0.5 + math.cos(2 * math.pi * i / seg) / 2,
                            0.5 + math.sin(2 * math.pi * i / seg) / 2,
                        )
                        for i in range(seg)
                    ]
                    c = luxels(rr * 2)
                    if pts is lo:
                        pts, uv = pts[::-1], uv[::-1]
                    self.poly(
                        caps.get("tex", tex) if isinstance(caps, dict) else tex, pts, uv, uv, (c, c)
                    )
                    del p

    def pipe(self, tex, pts, r, seg=6):
        for a, b in zip(pts, pts[1:]):
            self.prism(tex, a, b, r, seg=seg, wrap=(1, max(1, round(math.dist(a, b) / 2))))

    def card(self, tex, x, y, z, w, h, turn=0.0):
        """A flat cut-out standing on its foot."""
        dx, dy = math.cos(turn) * w / 2, math.sin(turn) * w / 2
        self.quad(
            tex,
            (x - dx, y - dy, z),
            (x + dx, y + dy, z),
            (x + dx, y + dy, z + h),
            (x - dx, y - dy, z + h),
        )

    def tree(self, tex, x, y, z, w, h):
        self.card(tex, x, y, z, w, h, 0.35)
        self.card(tex, x, y + 0.02, z, w, h, -0.75)

    def rail(self, pts, h=1.05, tex="rail"):
        """A guard rail is one picture with holes in it."""
        for a, b in zip(pts, pts[1:]):
            n = max(1, round(math.dist(a, b) / 1.6))
            self.quad(tex, a, b, (b[0], b[1], b[2] + h), (a[0], a[1], a[2] + h), (0, 0, n, 1))

    def glow(self, x, y, z, size, colour, power=1.0):
        """A soft additive picture in front of a lamp."""
        self.sprites.append((x, y, z, size, colour, power))

    def man(self, skin, x, y, z, h=1.8, turn=0.0, arm=0, coat=True):
        """Six boxes and one skin."""
        k = h / 1.8
        c, s = math.cos(turn), math.sin(turn)
        self.move = lambda p: (
            x + (p[0] * c - p[1] * s) * k,
            y + (p[0] * s + p[1] * c) * k,
            z + p[2] * k,
        )

        def part(
            w0, w1, d0, d1, z0, z1, front, side, back, cx=0.0, cx1=None, cy=0.0, cy1=None, top=None
        ):
            cx1 = cx if cx1 is None else cx1
            cy1 = cy if cy1 is None else cy1
            lo = [
                (cx - w0 / 2, cy - d0 / 2, z0),
                (cx + w0 / 2, cy - d0 / 2, z0),
                (cx + w0 / 2, cy + d0 / 2, z0),
                (cx - w0 / 2, cy + d0 / 2, z0),
            ]
            hi = [
                (cx1 - w1 / 2, cy1 - d1 / 2, z1),
                (cx1 + w1 / 2, cy1 - d1 / 2, z1),
                (cx1 + w1 / 2, cy1 + d1 / 2, z1),
                (cx1 - w1 / 2, cy1 + d1 / 2, z1),
            ]
            for i, r in enumerate((front, side, back, side)):
                j = (i + 1) % 4
                self.quad(skin, lo[i], lo[j], hi[j], hi[i], [q / N for q in r])
            if top:
                self.quad(skin, hi[0], hi[1], hi[2], hi[3], [q / N for q in top])

        leg, sleeve = (45, 25, 63, 63), (25, 26, 33, 60)
        for q in (-1, 1):
            part(0.15, 0.19, 0.2, 0.2, 0, 0.86, leg, leg, leg, q * 0.105)
        part(
            0.44 if coat else 0.38,
            0.47,
            0.3,
            0.27,
            0.5 if coat else 0.82,
            1.5,
            (0, 24, 24, 64) if coat else (0, 24, 24, 50),
            (24, 24, 34, 64),
            (24, 24, 44, 64),
            top=(25, 26, 40, 36),
        )
        for q in (-1, 1):
            up = arm == q
            hx, hy, hz = (q * 0.32, -0.42, 1.18) if up else (q * 0.31, -0.03, 0.78)
            part(0.1, 0.14, 0.11, 0.16, hz, 1.47, sleeve, sleeve, sleeve, hx, q * 0.285, hy, 0.0)
            part(
                0.09,
                0.1,
                0.1,
                0.1,
                hz - 0.12,
                hz,
                (53, 1, 63, 11),
                (53, 1, 63, 11),
                (53, 1, 63, 11),
                hx,
                None,
                hy - 0.02,
            )
        part(0.12, 0.12, 0.12, 0.12, 1.48, 1.56, (4, 20, 16, 24), (4, 20, 16, 24), (4, 20, 16, 24))
        part(
            0.2,
            0.22,
            0.22,
            0.24,
            1.54,
            1.84,
            (0, 0, 20, 24),
            (20, 0, 40, 24),
            (40, 0, 52, 24),
            cy=-0.01,
            top=(41, 1, 51, 23),
        )
        self.move = None
