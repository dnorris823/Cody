"""Shapes and materials for the facility model.

Everything is built from code, from scratch. x runs right, z runs up, y runs
into the hill. The hill is sliced open at y = 0 and the camera looks along +y.
One unit is one metre.
"""

import math
import random

import bpy

# ------------------------------------------------------------------ materials


def srgb(hex_):
    h = hex_.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i : i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


MATS = {}
# Every lamp belongs to one light group, so each group renders on its own.
EMITTERS = []


def mat(name, color, rough=0.8, metal=0.0, wear=0.0, scale=1.6, coat=0.0):
    """A painted or cast surface. `wear` adds faint uneven tone, like paint."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = srgb(color)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    if wear:
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        n = nt.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = 6
        n.inputs["Roughness"].default_value = 0.62
        nt.links.new(geo.outputs["Position"], n.inputs["Vector"])
        r = nt.nodes.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value = 0.3
        r.inputs["From Max"].default_value = 0.72
        r.inputs["To Min"].default_value = 1 - wear
        r.inputs["To Max"].default_value = 1 + wear * 0.35
        nt.links.new(n.outputs["Fac"], r.inputs["Value"])
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs["Factor"].default_value = 1
        mul.inputs[6].default_value = srgb(color)
        nt.links.new(r.outputs["Result"], mul.inputs[7])
        nt.links.new(mul.outputs[2], p.inputs["Base Color"])
        b = nt.nodes.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = 0.12
        b.inputs["Distance"].default_value = 0.03
        nt.links.new(n.outputs["Fac"], b.inputs["Height"])
        nt.links.new(b.outputs["Normal"], p.inputs["Normal"])
    MATS[name] = m
    return m


def lamp(group, color, power, ghost=False):
    """A light in one group. A ghost lamp is invisible while its group is off."""
    name = f"lamp-{group}-{color}-{power}-{int(ghost)}"
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    if ghost:
        nt.nodes.remove(p)
        out = nt.nodes["Material Output"]
        e = nt.nodes.new("ShaderNodeEmission")
        t = nt.nodes.new("ShaderNodeBsdfTransparent")
        a = nt.nodes.new("ShaderNodeAddShader")
        e.inputs["Color"].default_value = srgb(color)
        nt.links.new(e.outputs[0], a.inputs[0])
        nt.links.new(t.outputs[0], a.inputs[1])
        nt.links.new(a.outputs[0], out.inputs["Surface"])
        sock = e.inputs["Strength"]
    else:
        p.inputs["Base Color"].default_value = srgb("#d9d8d0")
        p.inputs["Roughness"].default_value = 0.35
        p.inputs["Emission Color"].default_value = srgb(color)
        sock = p.inputs["Emission Strength"]
    sock.default_value = 0
    EMITTERS.append((group, sock, power))
    MATS[name] = m
    return m


def glass(name, color="#dfeee8", rough=0.02, tint=0.12):
    """Thin panes: mostly see-through, a little reflection."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    out = nt.nodes["Material Output"]
    t = nt.nodes.new("ShaderNodeBsdfTransparent")
    c = srgb(color)
    t.inputs["Color"].default_value = tuple(1 - tint * (1 - v) * 2 for v in c[:3]) + (1,)
    g = nt.nodes.new("ShaderNodeBsdfGlossy")
    g.inputs["Roughness"].default_value = rough
    f = nt.nodes.new("ShaderNodeLayerWeight")
    f.inputs["Blend"].default_value = 0.18
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(f.outputs["Fresnel"], mx.inputs[0])
    nt.links.new(t.outputs[0], mx.inputs[1])
    nt.links.new(g.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs["Surface"])
    MATS[name] = m
    return m


# --------------------------------------------------------------------- shapes


class Kit:
    """Collects shapes by material, then makes one bevelled mesh for each."""

    def __init__(self, name, bevel=0.025):
        self.name = name
        self.bevel = bevel
        self.parts = {}

    def _add(self, m, verts, faces, smooth=False):
        v, f, s = self.parts.setdefault((m.name, smooth), ([], [], []))
        o = len(v)
        v.extend(verts)
        f.extend([tuple(i + o for i in q) for q in faces])

    def box(self, m, x0, x1, y0, y1, z0, z1, rot=0, at=None, tilt=0):
        """An axis box. `rot` turns it about z, `tilt` about x, round `at`."""
        vs = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]
        if rot or tilt:
            cx, cy, cz = at or ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
            c, s = math.cos(rot), math.sin(rot)
            ct, st = math.cos(tilt), math.sin(tilt)
            out = []
            for x, y, z in vs:
                x, y, z = x - cx, y - cy, z - cz
                y, z = y * ct - z * st, y * st + z * ct
                x, y = x * c - y * s, x * s + y * c
                out.append((x + cx, y + cy, z + cz))
            vs = out
        self._add(
            m,
            vs,
            [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)],
        )

    def cyl(self, m, a, b, r, r2=None, seg=20, caps=True):
        """A cylinder or cone from point a to point b."""
        r2 = r if r2 is None else r2
        ax = [b[i] - a[i] for i in range(3)]
        n = math.sqrt(sum(c * c for c in ax)) or 1
        w = [c / n for c in ax]
        t = (0, 0, 1) if abs(w[2]) < 0.9 else (1, 0, 0)
        u = [w[1] * t[2] - w[2] * t[1], w[2] * t[0] - w[0] * t[2], w[0] * t[1] - w[1] * t[0]]
        k = math.sqrt(sum(c * c for c in u))
        u = [c / k for c in u]
        v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]
        vs = []
        for p, rr in ((a, r), (b, r2)):
            for i in range(seg):
                q = 2 * math.pi * i / seg
                c, s = math.cos(q) * rr, math.sin(q) * rr
                vs.append(tuple(p[j] + u[j] * c + v[j] * s for j in range(3)))
        fs = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
        if caps:
            fs += [tuple(reversed(range(seg))), tuple(range(seg, 2 * seg))]
        self._add(m, vs, fs, True)

    def ring(self, m, c, r, t, axis="z", seg=48, sides=10, a0=0.0, a1=2 * math.pi):
        """A torus or part of one."""
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6
        cols = seg if full else seg + 1
        vs = []
        for i in range(cols):
            q = a0 + (a1 - a0) * i / seg
            for j in range(sides):
                p = 2 * math.pi * j / sides
                rr = r + t * math.cos(p)
                x, y, z = rr * math.cos(q), rr * math.sin(q), t * math.sin(p)
                if axis == "y":
                    x, y, z = x, z, y
                elif axis == "x":
                    x, y, z = z, x, y
                vs.append((c[0] + x, c[1] + y, c[2] + z))
        fs = []
        for i in range(seg):
            for j in range(sides):
                a, b = i % cols, (i + 1) % cols
                k = (j + 1) % sides
                fs.append((a * sides + j, b * sides + j, b * sides + k, a * sides + k))
        self._add(m, vs, fs, True)

    def ball(self, m, c, r, seg=16, squash=1.0, half=False):
        rows = seg // 2
        top = rows // 2 if half else rows
        vs = []
        for i in range(top + 1):
            p = math.pi * i / rows
            for j in range(seg):
                q = 2 * math.pi * j / seg
                vs.append(
                    (
                        c[0] + r * math.sin(p) * math.cos(q),
                        c[1] + r * math.sin(p) * math.sin(q),
                        c[2] + r * math.cos(p) * squash,
                    )
                )
        fs = []
        for i in range(top):
            for j in range(seg):
                k = (j + 1) % seg
                fs.append((i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k, i * seg + k))
        self._add(m, vs, fs, True)

    def pipe(self, m, pts, r, seg=12):
        """A pipe through points, with a ball at each elbow."""
        for a, b in zip(pts, pts[1:]):
            self.cyl(m, a, b, r, seg=seg)
        for p in pts[1:-1]:
            self.ball(m, p, r * 1.12, seg=seg)

    def flange(self, m, p, r, axis=0, w=0.08):
        a, b = list(p), list(p)
        a[axis] -= w
        b[axis] += w
        self.cyl(m, a, b, r, seg=16)

    def rail(self, m, pts, h=1.0, step=1.2, r=0.028):
        """A guard rail along floor points."""
        for a, b in zip(pts, pts[1:]):
            d = math.dist(a, b)
            n = max(1, round(d / step))
            for i in range(n + 1):
                p = [a[k] + (b[k] - a[k]) * i / n for k in range(3)]
                self.cyl(m, p, (p[0], p[1], p[2] + h), r, seg=8)
            for f in (1.0, 0.55):
                self.cyl(
                    m,
                    (a[0], a[1], a[2] + h * f),
                    (b[0], b[1], b[2] + h * f),
                    r,
                    seg=8,
                )

    def ladder(self, m, x, y, z0, z1, w=0.45):
        for s in (-1, 1):
            self.cyl(m, (x + s * w / 2, y, z0), (x + s * w / 2, y, z1), 0.03, seg=8)
        z = z0 + 0.25
        while z < z1:
            self.cyl(m, (x - w / 2, y, z), (x + w / 2, y, z), 0.02, seg=6)
            z += 0.3

    def person(self, x, y, z, coat, legs, skin, hair, turn=0.0, h=1.75, arm=None):
        """A model maker's scale figure."""
        k = h / 1.75
        c, s = math.cos(turn), math.sin(turn)

        def at(dx, dy, dz):
            return (x + (dx * c - dy * s) * k, y + (dx * s + dy * c) * k, z + dz * k)

        for i in (-1, 1):
            self.cyl(legs, at(i * 0.09, 0, 0), at(i * 0.09, 0, 0.8), 0.075 * k, 0.09 * k, seg=10)
            hand = at(i * 0.3, -0.05, 0.82)
            if arm == i:
                hand = at(i * 0.38, -0.42, 1.25)
            self.cyl(coat, at(i * 0.2, 0, 1.36), hand, 0.055 * k, 0.045 * k, seg=8)
            self.ball(skin, hand, 0.055 * k, seg=8)
        self.cyl(coat, at(0, 0, 0.62), at(0, 0, 1.02), 0.185 * k, 0.15 * k, seg=16)
        self.cyl(coat, at(0, 0, 1.02), at(0, 0, 1.36), 0.15 * k, 0.185 * k, seg=16)
        self.ball(coat, at(0, 0, 1.36), 0.185 * k, seg=16, squash=0.45)
        self.cyl(skin, at(0, 0, 1.4), at(0, 0, 1.52), 0.055 * k, seg=8)
        self.ball(skin, at(0, -0.01, 1.62), 0.105 * k, seg=16, squash=1.18)
        self.ball(hair, at(0, 0.025, 1.65), 0.108 * k, seg=16, squash=1.05)

    def build(self):
        made = []
        for (mname, smooth), (v, f, _) in self.parts.items():
            me = bpy.data.meshes.new(f"{self.name}-{mname}")
            me.from_pydata(v, [], f)
            me.materials.append(MATS[mname])
            if smooth:
                me.shade_smooth()
                me.set_sharp_from_angle(angle=math.radians(40))
            me.validate()
            ob = bpy.data.objects.new(me.name, me)
            bpy.context.scene.collection.objects.link(ob)
            if self.bevel and not smooth:
                b = ob.modifiers.new("bevel", "BEVEL")
                b.width = self.bevel
                b.segments = 2
                b.limit_method = "ANGLE"
                b.harden_normals = False
            made.append(ob)
        return made


def seeded(n):
    return random.Random(n)
