"""The facility: a mesa sliced open, with a room for each part of a home.

Run with a Python that has the `bpy` package. See README.md in this folder.
"""

import argparse
import json
import math
import os
import sys

import bpy
from mathutils import Vector, noise

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import EMITTERS, Kit, glass, lamp, mat, seeded, srgb  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--ppu", type=float, default=14, help="pixels per metre")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--layers", default="all")
ap.add_argument("--crop", default="", help="x0,x1,z0,z1 for a close look")
args = ap.parse_args()

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# --------------------------------------------------------------------- layout

FRAME = {"x0": -44.0, "x1": 48.0, "z0": -38.0, "z1": 15.0}
CAM = {"x": 1.0, "d": 70.0, "eye": 2.2}
DEPTH = 8.5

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
# The tunnel stops either side of the silo.
SPANS = ((TUNNEL[0], SILO[0] - 0.35), (SILO[1] + 0.35, TUNNEL[1]))

# ------------------------------------------------------------------ materials

concrete = mat("concrete", "#b4b2aa", 0.92, wear=0.22, scale=1.1)
lining = mat("lining", "#cfcdc4", 0.85, wear=0.12, scale=0.8)
floor_grey = mat("floor-grey", "#8f9591", 0.45, wear=0.2, scale=0.9)
floor_green = mat("floor-green", "#5e7f70", 0.38, wear=0.16, scale=0.9)
floor_red = mat("floor-red", "#8a4a3c", 0.42, wear=0.16, scale=0.9)
floor_tan = mat("floor-tan", "#b39a72", 0.5, wear=0.14, scale=0.9)
seafoam = mat("seafoam", "#a9c9b4", 0.72, wear=0.1, scale=0.7)
green_dado = mat("green-dado", "#4f7c69", 0.62, wear=0.1, scale=0.7)
beige = mat("beige", "#d3c5a4", 0.74, wear=0.1, scale=0.7)
tan_dado = mat("tan-dado", "#9a7b52", 0.66, wear=0.1, scale=0.7)
white_tile = mat("white-tile", "#e4e6df", 0.28, wear=0.06, scale=0.6)
blue_dado = mat("blue-dado", "#3f7f92", 0.35, wear=0.08, scale=0.6)
enamel = mat("enamel", "#eceae2", 0.25, wear=0.03, coat=0.4)
orange = mat("orange", "#e2571a", 0.42, wear=0.08)
yellow = mat("yellow", "#efb61f", 0.45, wear=0.08)
red = mat("red", "#b3261c", 0.45, wear=0.08)
steel = mat("steel", "#a3a9ab", 0.34, metal=0.9, wear=0.12)
dark = mat("dark-steel", "#3d4447", 0.5, metal=0.35, wear=0.12)
black = mat("black", "#1a1c1d", 0.6)
grey = mat("grey-paint", "#79837f", 0.5, wear=0.08)
navy = mat("navy", "#2e4a63", 0.6, wear=0.05)
wood = mat("wood", "#a87848", 0.55, wear=0.25, scale=3)
soil = mat("soil", "#4b3427", 0.95, wear=0.4, scale=4)
leaf = mat("leaf", "#4f8a3c", 0.6, wear=0.3, scale=5)
leaf2 = mat("leaf-pale", "#8fb04e", 0.6, wear=0.3, scale=5)
leaf3 = mat("leaf-blue", "#4d7f6a", 0.6, wear=0.3, scale=5)
scrub = mat("scrub", "#6f7554", 0.95, wear=0.4, scale=3)
asphalt = mat("asphalt", "#6b6863", 0.9, wear=0.2, scale=1)
cloth_a = mat("cloth-orange", "#d8763c", 0.95, wear=0.15, scale=6)
cloth_b = mat("cloth-blue", "#58809c", 0.95, wear=0.15, scale=6)
cloth_c = mat("cloth-mustard", "#c9a23e", 0.95, wear=0.15, scale=6)
cloth_w = mat("cloth-white", "#e9e5da", 0.95, wear=0.08, scale=6)
card = mat("cardboard", "#b98f5f", 0.9, wear=0.15, scale=3)
card2 = mat("archive-box", "#c9c3b0", 0.85, wear=0.12, scale=3)
skin_a = mat("skin-a", "#8a5a3c", 0.7)
skin_b = mat("skin-b", "#d9a583", 0.7)
coat = mat("lab-coat", "#f1efe8", 0.85)
hair_a = mat("hair-a", "#2a201b", 0.8)
hair_b = mat("hair-b", "#7a4a26", 0.8)
screen_off = mat("screen-off", "#20302c", 0.12, coat=0.6)
pane = glass("pane")
dome_pane = glass("dome-pane", "#d5efe4", 0.03, 0.1)
hot_white = "#fff1d6"
tube_white = "#f3ffee"


def bands_material(name, face):
    """Rock in layers. The cut face is crisp, the weathered hill is dusty."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes
    L = nt.links.new
    p = n["Principled BSDF"]
    p.inputs["Roughness"].default_value = 0.93
    geo = n.new("ShaderNodeNewGeometry")
    sep = n.new("ShaderNodeSeparateXYZ")
    L(geo.outputs["Position"], sep.inputs[0])
    # Slow folds, then a small ragged edge.
    st = n.new("ShaderNodeMapping")
    st.inputs["Scale"].default_value = (0.055, 0.055, 0.02)
    L(geo.outputs["Position"], st.inputs["Vector"])
    n1 = n.new("ShaderNodeTexNoise")
    n1.inputs["Scale"].default_value = 1.0
    n1.inputs["Detail"].default_value = 3
    L(st.outputs[0], n1.inputs["Vector"])
    n2 = n.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 1.3
    n2.inputs["Detail"].default_value = 8
    n2.inputs["Roughness"].default_value = 0.65
    L(geo.outputs["Position"], n2.inputs["Vector"])

    def mathn(op, a, b):
        k = n.new("ShaderNodeMath")
        k.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)):
                k.inputs[i].default_value = v
            else:
                L(v, k.inputs[i])
        return k.outputs[0]

    warp = mathn("MULTIPLY", mathn("SUBTRACT", n1.outputs["Fac"], 0.5), 1.5)
    rough = mathn("MULTIPLY", mathn("SUBTRACT", n2.outputs["Fac"], 0.5), 0.36 if face else 0.9)
    z = mathn("ADD", mathn("ADD", sep.outputs["Z"], warp), rough)
    if not face:
        # Far mesas rise above ours, so their layers run on from the top.
        z = mathn("MULTIPLY", mathn("ABSOLUTE", mathn("SUBTRACT", z, 1.2), 0), -1)
    depth = mathn("MULTIPLY", z, -1 / 42)
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT" if face else "EASE"
    # Three dark seams run where the room names sit, so a name always reads.
    layers = [
        (0.0, "#3b3640"),
        (2.45, "#7a7076"),
        (2.8, "#c2a184"),
        (4.0, "#e0d3b4"),
        (4.6, "#9fa69a"),
        (6.0, "#ac6a55"),
        (6.6, "#cdb597"),
        (7.5, "#e3dac2"),
        (7.95, "#4b4855"),
        (11.0, "#8a8390"),
        (11.4, "#b79a8e"),
        (12.6, "#dccfb6"),
        (13.4, "#9fa8a4"),
        (15.2, "#b9a99a"),
        (16.4, "#d6ccb4"),
        (17.0, "#8e9a92"),
        (18.6, "#a8aca4"),
        (21.6, "#cfc8b2"),
        (22.2, "#454753"),
        (25.3, "#868b93"),
        (25.7, "#b9b8ac"),
        (27.4, "#98a29c"),
        (29.0, "#bcc0b4"),
        (31.6, "#a9b3aa"),
    ]
    els = ramp.color_ramp.elements
    while len(els) > 1:
        els.remove(els[-1])
    els[0].position = 0
    els[0].color = srgb(layers[0][1])
    for d, c in layers[1:]:
        e = els.new(d / 42)
        e.color = srgb(c)
    L(depth, ramp.inputs[0])
    # Grain and pebbles.
    v = n.new("ShaderNodeTexVoronoi")
    v.inputs["Scale"].default_value = 3.2
    L(geo.outputs["Position"], v.inputs["Vector"])
    n3 = n.new("ShaderNodeTexNoise")
    n3.inputs["Scale"].default_value = 7
    n3.inputs["Detail"].default_value = 8
    L(geo.outputs["Position"], n3.inputs["Vector"])
    g = mathn("ADD", mathn("MULTIPLY", n3.outputs["Fac"], 0.5), 0.75)
    mul = n.new("ShaderNodeMix")
    mul.data_type = "RGBA"
    mul.blend_type = "MULTIPLY"
    mul.inputs["Factor"].default_value = 1
    L(ramp.outputs[0], mul.inputs[6])
    L(g, mul.inputs[7])
    col = mul.outputs[2]
    if not face:
        # Flat ground gathers sand. Steep ground shows the rock.
        nz = n.new("ShaderNodeSeparateXYZ")
        L(geo.outputs["Normal"], nz.inputs[0])
        mr = n.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.72
        mr.inputs["From Max"].default_value = 0.93
        L(nz.outputs["Z"], mr.inputs["Value"])
        sand = n.new("ShaderNodeMix")
        sand.data_type = "RGBA"
        L(mr.outputs[0], sand.inputs["Factor"])
        L(col, sand.inputs[6])
        sr = n.new("ShaderNodeValToRGB")
        sr.color_ramp.elements[0].color = srgb("#b39a78")
        sr.color_ramp.elements[1].color = srgb("#d6bf99")
        sr.color_ramp.elements[0].position = 0.35
        sr.color_ramp.elements[1].position = 0.7
        L(n2.outputs["Fac"], sr.inputs[0])
        L(sr.outputs[0], sand.inputs[7])
        # Distance bleaches the rock.
        ln = n.new("ShaderNodeSeparateXYZ")
        L(geo.outputs["Position"], ln.inputs[0])
        hz = n.new("ShaderNodeMapRange")
        hz.inputs["From Min"].default_value = 60
        hz.inputs["From Max"].default_value = 330
        hz.inputs["To Max"].default_value = 0.72
        L(ln.outputs["Y"], hz.inputs["Value"])
        air = n.new("ShaderNodeMix")
        air.data_type = "RGBA"
        L(hz.outputs[0], air.inputs["Factor"])
        L(sand.outputs[2], air.inputs[6])
        air.inputs[7].default_value = srgb("#d3cbc6")
        col = air.outputs[2]
    L(col, p.inputs["Base Color"])
    b = n.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.5 if face else 0.8
    b.inputs["Distance"].default_value = 0.08 if face else 0.35
    L(n2.outputs["Fac"] if not face else n3.outputs["Fac"], b.inputs["Height"])
    L(b.outputs["Normal"], p.inputs["Normal"])
    from kit import MATS

    MATS[name] = m
    return m


rock_face = bands_material("rock-face", True)
rock_hill = bands_material("rock-hill", False)

# -------------------------------------------------------------------- terrain


def n2(x, y, s, o=0.0):
    return noise.fractal(Vector((x * s + o, y * s - o, o)), 1.0, 2.0, 5)


def sd_box(x, y, cx, cy, hx, hy, r):
    qx, qy = abs(x - cx) - hx + r, abs(y - cy) - hy + r
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def cliff(d, top, foot, wall=1.6, talus=8.0, share=0.62):
    """Height for a distance outside a mesa's edge: a wall, then a slope."""
    if d <= 0:
        return top
    drop = top - foot
    if d < wall:
        t = d / wall
        return top - drop * share * (t * t * (3 - 2 * t))
    t = min(1, (d - wall) / talus)
    return top - drop * (share + (1 - share) * (1 - (1 - t) ** 2))


FAR = [
    (-78, 210, 46, 26, 15),
    (74, 250, 60, 30, 21),
    (8, 330, 70, 34, 17),
    (-190, 300, 80, 40, 24),
    (190, 330, 70, 40, 19),
]


def height(x, y):
    foot = -7.5 + n2(x, y, 0.03, 3) * 0.7 * min(1, max(0, (abs(x - 1) - 26) / 8 + y / 40))
    edge = n2(x, y, 0.11, 7) * 2.6 * min(1, y / 6 + 0.25)
    d = sd_box(x, y, 1.2, 8, 21.4, 27, 11) + edge
    z = cliff(d, 0.0, foot)
    if d < 0:
        z += n2(x, y, 0.16, 2) * 0.22 * min(1, y / 9)
    for fx, fy, hx, hy, top in FAR:
        if abs(x - fx) < hx + 40 and abs(y - fy) < hy + 40:
            e = n2(x, y, 0.03, fx) * 14
            z = max(z, cliff(sd_box(x, y, fx, fy, hx, hy, 20) + e, top, -8, 5, 34, 0.5))
    return z


def terrain():
    xs, x = [], -340.0
    while x < 340:
        xs.append(x)
        a = abs(x - 1)
        x += 0.32 if a < 34 else 0.9 if a < 60 else 3.2 if a < 140 else 6
    ys, y = [0.0], 0.0
    while y < 460:
        y += 0.32 if y < 40 else 1.0 if y < 70 else 3.4 if y < 180 else 5
        ys.append(y)
    v = [(x, y, height(x, y)) for y in ys for x in xs]
    w = len(xs)
    f = [
        (j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)
        for j in range(len(ys) - 1)
        for i in range(w - 1)
        # Leave the shaft and the silo open to the sky.
        if not (
            ys[j] < 3.4
            and (SHAFT[0] - 0.2 < xs[i] < SHAFT[1] - 0.1 or SILO[0] - 0.2 < xs[i] < SILO[1] - 0.1)
        )
    ]
    me = bpy.data.meshes.new("hill")
    me.from_pydata(v, [], f)
    me.materials.append(rock_hill)
    me.shade_smooth()
    ob = bpy.data.objects.new("hill", me)
    scene.collection.objects.link(ob)


def outline_rect(r, g=0.0, cut=0.0):
    x0, x1, z0, z1 = r[0] - g, r[1] + g, r[2] - g, r[3] + g
    if cut:
        return [(x0, z0), (x1, z0), (x1, z1 - cut), (x1 - cut, z1), (x0 + cut, z1), (x0, z1 - cut)]
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def outline_arch(r, g=0.0, seg=10):
    """A tunnel that runs off both sides. Only its floor and crown show."""
    return outline_rect((r[0], r[1], r[2] - g, r[3] + g))


def flat(name, loops, m, y, thick):
    """A flat plate at depth y with holes in it."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = thick / 2
    for pts in loops:
        s = cu.splines.new("POLY")
        s.points.add(len(pts) - 1)
        for i, (x, z) in enumerate(pts):
            s.points[i].co = (x, z, 0, 1)
        s.use_cyclic_u = True
    cu.materials.append(m)
    ob = bpy.data.objects.new(name, cu)
    ob.rotation_euler.x = math.pi / 2
    ob.location.y = y + thick / 2
    scene.collection.objects.link(ob)


LIP = 0.42


def cut_face():
    pts = []
    x = -120.0
    while x <= 120:
        pts.append((x, height(x, 0) - 0.005))
        x += 0.32
    outline = [*pts, (120, -60), (-120, -60)]
    holes = [outline_rect(r, LIP, 1.6 if k == "chamber" else 0) for k, r in ROOMS.items()]
    for a, b in SPANS:
        holes.append(outline_rect((a, b, TUNNEL[2], TUNNEL[3]), LIP))
    for r in (SHAFT, SILO):
        holes.append(outline_rect((r[0], r[1], r[2], 4.0), LIP * 0.8))
    # The tunnel, the shaft and the silo reach the outline, so cut in pieces.
    from shapely.geometry import Polygon

    solid = Polygon(outline)
    for h in holes:
        solid = solid.difference(Polygon(h))
    for i, g in enumerate(getattr(solid, "geoms", [solid])):
        loops = [list(g.exterior.coords)[:-1], *[list(h.coords)[:-1] for h in g.interiors]]
        flat(f"face{i}", loops, rock_face, 0.0, 0.3)
    # The concrete lining, a hair proud of the rock.
    for k, r in ROOMS.items():
        c = 1.6 if k == "chamber" else 0
        flat(f"lip-{k}", [outline_rect(r, LIP, c), outline_rect(r, 0, c * 0.8)], lining, -0.05, 0.5)
    t = TUNNEL
    for i, (a, b) in enumerate(SPANS):
        flat(f"lip-t{i}", [outline_rect((a, b, t[2] - LIP, t[2]))], lining, -0.05, 0.5)
    tops = [(SPANS[0][0], SHAFT[0] - 0.3), (SHAFT[1] + 0.3, SPANS[0][1]), SPANS[1]]
    for i, (a, b) in enumerate(tops):
        flat(f"lip-u{i}", [outline_rect((a, b, t[3], t[3] + LIP))], lining, -0.05, 0.5)
    for r in (SHAFT, SILO):
        for a in (r[0] - 0.33, r[1]):
            flat(
                f"lip-s{a}",
                [outline_rect((a, a + 0.33, r[2] - (0 if r is SHAFT else 0.33), r[3]))],
                lining,
                -0.05,
                0.5,
            )
    flat(
        "lip-sb",
        [outline_rect((SILO[0] - 0.33, SILO[1] + 0.33, SILO[2] - 0.4, SILO[2]))],
        lining,
        -0.05,
        0.5,
    )


# ---------------------------------------------------------------------- rooms


def shell(k, r, wall, dado, floor, dado_h=1.7, depth=DEPTH, ribs=True):
    x0, x1, z0, z1 = r
    k.box(floor, x0 - 0.4, x1 + 0.4, 0, depth, z0 - 0.4, z0)
    k.box(concrete, x0 - 0.4, x1 + 0.4, 0, depth, z1, z1 + 0.4)
    for a, b in ((x0 - 0.4, x0), (x1, x1 + 0.4)):
        k.box(wall, a, b, 0.1, depth, z0 + dado_h, z1)
        k.box(dado, a - 0.005, b + 0.005, 0.1, depth, z0, z0 + dado_h)
    k.box(wall, x0, x1, depth, depth + 0.3, z0 + dado_h, z1)
    k.box(dado, x0, x1, depth - 0.01, depth + 0.3, z0, z0 + dado_h)
    k.box(enamel, x0, x1, depth - 0.03, depth, z0 + dado_h, z0 + dado_h + 0.07)
    if ribs:
        n = max(2, round((x1 - x0) / 3.4))
        for i in range(1, n):
            x = x0 + (x1 - x0) * i / n
            k.box(concrete, x - 0.12, x + 0.12, 0.3, depth, z1 - 0.34, z1)


def tubes(k, group, r, color, power, n=3, y=(2.0, 5.2), drop=0.55, length=1.9):
    """Fluorescent fittings hung from the ceiling."""
    x0, x1, _, z1 = r
    em = lamp(group, color, power)
    for i in range(n):
        cx = x0 + (x1 - x0) * (i + 0.5) / n
        for yy in y:
            z = z1 - drop
            k.box(enamel, cx - length / 2, cx + length / 2, yy - 0.2, yy + 0.2, z, z + 0.1)
            for s in (-0.1, 0.1):
                k.cyl(
                    em,
                    (cx - length / 2 + 0.06, yy + s, z - 0.05),
                    (cx + length / 2 - 0.06, yy + s, z - 0.05),
                    0.045,
                    seg=10,
                )
            for s in (-0.6, 0.6):
                k.cyl(
                    dark, (cx + s * length / 2, yy, z), (cx + s * length / 2, yy, z1), 0.012, seg=6
                )


def door(k, x, y, z, c=grey, w=1.1, h=2.15):
    k.box(enamel, x - w / 2 - 0.1, x + w / 2 + 0.1, y - 0.06, y + 0.05, z, z + h + 0.1)
    k.box(c, x - w / 2, x + w / 2, y - 0.09, y, z, z + h)
    k.box(screen_off, x + 0.05, x + 0.3, y - 0.1, y, z + 1.25, z + 1.85)
    k.cyl(
        steel,
        (x - w / 2 + 0.14, y - 0.16, z + 1.0),
        (x - w / 2 + 0.14, y - 0.09, z + 1.0),
        0.04,
        seg=8,
    )


def extinguisher(k, x, y, z):
    k.cyl(red, (x, y, z), (x, y, z + 0.5), 0.09, seg=12)
    k.cyl(black, (x, y, z + 0.5), (x, y, z + 0.6), 0.035, seg=8)


def control():
    """The living room: a control room, with the good sofa in front."""
    k = Kit("control")
    r = ROOMS["control"]
    x0, x1, z0, z1 = r
    rnd = seeded(4)
    shell(k, r, seafoam, green_dado, floor_green, 1.4)
    tubes(k, "control", r, hot_white, 26, 3, (2.4, 5.4))
    # The big board: a plan of the place in lit tiles.
    bx0, bx1, bz0, bz1 = x0 + 1.5, x1 - 1.5, z0 + 1.7, z1 - 0.8
    k.box(dark, bx0 - 0.12, bx1 + 0.12, 8.1, 8.4, bz0 - 0.12, bz1 + 0.12)
    k.box(beige, bx0, bx1, 8.02, 8.1, bz0, bz1)
    lit = [
        lamp("control", c, p)
        for c, p in (("#ffb347", 7), ("#8dffb0", 6), ("#ff6a4a", 6), ("#fff3d0", 8))
    ]
    for i in range(5):
        z = bz0 + 0.35 + i * 0.44
        a = bx0 + 0.4 + rnd.random() * 1.2
        while a < bx1 - 1:
            b = min(bx1 - 0.4, a + 0.8 + rnd.random() * 1.9)
            k.box((orange, navy, green_dado, red)[i % 4], a, b, 7.99, 8.03, z - 0.035, z + 0.035)
            k.box(rnd.choice(lit), b - 0.12, b + 0.12, 7.96, 8.03, z - 0.12, z + 0.12)
            if rnd.random() < 0.6 and i < 4:
                k.box((orange, navy)[i % 2], b - 0.035, b + 0.035, 7.99, 8.03, z, z + 0.44)
            a = b + 0.3
    # Two rows of desks, stepped.
    for row, (y, lift) in enumerate(((5.6, 0.0), (3.3, 0.35))):
        if lift:
            k.box(floor_grey, x0 + 0.6, x1 - 0.6, 2.2, 4.4, z0, z0 + lift)
        n = 4 if row == 0 else 3
        for i in range(n):
            w = 1.7
            cx = x0 + 1.9 + (x1 - x0 - 3.8) * i / (n - 1)
            zz = z0 + lift
            k.box(seafoam, cx - w / 2, cx + w / 2, y, y + 0.7, zz, zz + 0.74)
            k.box(
                enamel,
                cx - w / 2 - 0.04,
                cx + w / 2 + 0.04,
                y - 0.12,
                y + 0.75,
                zz + 0.74,
                zz + 0.8,
            )
            k.box(grey, cx - w / 2, cx + w / 2, y + 0.38, y + 0.72, zz + 0.8, zz + 1.3, tilt=-0.2)
            for sx in (-0.42, 0.42):
                scr = lamp("control", "#9dffc4" if rnd.random() < 0.6 else "#ffc46b", 5)
                k.box(
                    scr,
                    cx + sx - 0.28,
                    cx + sx + 0.28,
                    y + 0.33,
                    y + 0.4,
                    zz + 0.9,
                    zz + 1.24,
                    tilt=-0.2,
                )
            for b in range(9):
                bx = cx - w / 2 + 0.14 + b * 0.18
                k.box(
                    rnd.choice([red, yellow, enamel, black]),
                    bx - 0.04,
                    bx + 0.04,
                    y - 0.02,
                    y + 0.06,
                    zz + 0.8,
                    zz + 0.83,
                )
            # The chair.
            if row == 0 or i == 1:
                k.cyl(steel, (cx, y - 0.65, zz), (cx, y - 0.65, zz + 0.45), 0.035, seg=8)
                k.box(orange, cx - 0.24, cx + 0.24, y - 0.88, y - 0.42, zz + 0.45, zz + 0.52)
                k.box(orange, cx - 0.22, cx + 0.22, y - 0.92, y - 0.86, zz + 0.6, zz + 1.0)
    # The sofa. It is a living room, after all.
    sx = x1 - 2.6
    k.box(cloth_a, sx - 1.1, sx + 1.1, 1.0, 1.8, z0 + 0.16, z0 + 0.46)
    k.box(cloth_a, sx - 1.1, sx + 1.1, 0.8, 1.05, z0 + 0.16, z0 + 0.86)
    for s in (-1, 1):
        k.box(cloth_a, sx + s * 1.12 - 0.12, sx + s * 1.12 + 0.12, 0.8, 1.8, z0 + 0.16, z0 + 0.66)
    k.box(cloth_c, sx - 0.95, sx - 0.55, 1.05, 1.2, z0 + 0.46, z0 + 0.84, tilt=0.2)
    lx = x1 - 0.75
    k.cyl(dark, (lx, 1.2, z0), (lx, 1.2, z0 + 1.7), 0.025, seg=8)
    k.cyl(dark, (lx, 1.2, z0), (lx, 1.2, z0 + 0.04), 0.18, seg=16)
    k.cyl(
        lamp("control", "#ffcf8a", 8),
        (lx, 1.2, z0 + 1.55),
        (lx, 1.2, z0 + 1.95),
        0.26,
        0.17,
        seg=18,
        caps=False,
    )
    door(k, x0 + 0.85, 8.45, z0)
    k.person(x0 + 4.3, 4.6, z0, coat, navy, skin_b, hair_b, 2.8, arm=1)
    k.person(x0 + 5.3, 2.5, z0 + 0.35, coat, dark, skin_a, hair_a, 0.4)
    k.build()


def chamber():
    """The kitchen: the test chamber, where everything gets hot."""
    k = Kit("chamber")
    r = ROOMS["chamber"]
    x0, x1, z0, z1 = r
    D = 11.0
    k.box(floor_grey, x0 - 0.4, x1 + 0.4, 0, D, z0 - 0.4, z0)
    k.box(concrete, x0 + 1.2, x1 - 1.2, 0.36, D, z1, z1 + 0.4)
    for s, a in ((-1, x0), (1, x1)):
        k.box(concrete, min(a, a + s * 0.4), max(a, a + s * 0.4), 0.1, D, z0, z1 - 1.28)
        # The chamfer at the crown.
        c = 1.3
        q = [(a, z1 - c), (a - s * c, z1), (a - s * c, z1 + 0.4), (a + s * 0.35, z1 - c)]
        vs = [(x, y, z) for y in (0.36, D) for x, z in q]
        k._add(
            concrete,
            vs,
            [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1), (4, 5, 6, 7)],
        )
        for i in range(5):
            y = 1.0 + i * 2.2
            k.box(
                seafoam, min(a - s * 0.18, a), max(a - s * 0.18, a), y, y + 1.6, z0 + 0.4, z1 - 1.8
            )
            for z in range(3):
                k.box(
                    green_dado,
                    min(a - s * 0.22, a),
                    max(a - s * 0.22, a),
                    y + 0.15,
                    y + 1.45,
                    z0 + 0.8 + z * 3.4,
                    z0 + 1.1 + z * 3.4,
                )
    k.box(concrete, x0, x1, D, D + 0.3, z0, z1)
    for i in range(6):
        x = x0 + 0.12 + i * (x1 - x0 - 0.24) / 6
        k.box(seafoam, x + 0.08, x + (x1 - x0) / 6 - 0.1, D - 0.16, D, z0 + 3.4, z1 - 0.6)
        k.box(green_dado, x + 0.08, x + (x1 - x0) / 6 - 0.1, D - 0.18, D, z0 + 0.3, z0 + 3.2)
    cy = 5.4
    # The table: a stepped pad, a painted ring, and the pedestal.
    k.cyl(concrete, (0, cy, z0), (0, cy, z0 + 0.35), 3.5, seg=64)
    k.cyl(dark, (0, cy, z0 + 0.35), (0, cy, z0 + 0.42), 3.1, seg=64)
    for i in range(24):
        a = 2 * math.pi * i / 24
        k.box(
            yellow if i % 2 else black,
            -0.34,
            0.34,
            cy - 3.36,
            cy - 3.12,
            z0 + 0.345,
            z0 + 0.365,
            rot=a,
            at=(0, cy, z0 + 0.35),
        )
    k.cyl(steel, (0, cy, z0 + 0.42), (0, cy, z0 + 0.8), 1.35, 1.05, seg=40)
    k.cyl(orange, (0, cy, z0 + 0.8), (0, cy, z0 + 1.0), 1.0, seg=40)
    k.cyl(steel, (0, cy, z0 + 1.0), (0, cy, z0 + 1.25), 0.6, 0.4, seg=32)
    # The machine above: a stack of rings, narrowing to a nozzle.
    top = z1
    stack = [
        (0.0, 2.0, 1.1, grey),
        (1.1, 2.35, 0.35, orange),
        (1.45, 1.85, 0.7, enamel),
        (2.15, 2.1, 0.22, steel),
        (2.37, 1.5, 0.8, enamel),
        (3.17, 1.65, 0.2, steel),
        (3.37, 1.05, 0.6, grey),
    ]
    for d, rad, h, m in stack:
        k.cyl(m, (0, cy, top - d), (0, cy, top - d - h), rad, seg=48)
    k.cyl(steel, (0, cy, top - 3.97), (0, cy, top - 4.75), 0.85, 0.28, seg=40)
    for i in range(8):
        a = 2 * math.pi * i / 8 + 0.2
        px, py = math.cos(a) * 1.95, cy + math.sin(a) * 1.95
        k.cyl(dark, (px, py, top - 1.45), (px, py, top - 2.2), 0.13, seg=10)
        k.cyl(yellow, (px, py, top - 1.6), (px, py, top - 1.75), 0.15, seg=10)
    # Three arms that swing round the sample.
    for i, a in enumerate((math.radians(205), math.radians(335), math.radians(90))):
        px, py = math.cos(a) * 2.45, cy + math.sin(a) * 2.45
        k.cyl(steel, (px, py, top - 1.3), (px, py, z0 + 3.1), 0.12, seg=12)
        k.box(orange, px - 0.32, px + 0.32, py - 0.32, py + 0.32, z0 + 4.6, z0 + 5.7, rot=a)
        k.cyl(enamel, (px, py, z0 + 3.1), (px, py, z0 + 4.6), 0.3, seg=20)
        k.cyl(steel, (px, py, z0 + 2.7), (px, py, z0 + 3.1), 0.12, 0.3, seg=20)
    # The gallery half way up, with the lookout and its counter.
    gz = z0 + 6.3
    for a, b, c, d in ((x0, x0 + 1.15, 0.2, D), (x1 - 1.15, x1, 0.2, D), (x0, x1, D - 1.3, D)):
        k.box(dark, a, b, c, d, gz - 0.12, gz)
    k.rail(
        yellow,
        [
            (x0 + 1.12, 0.3, gz),
            (x0 + 1.12, D - 1.3, gz),
            (x1 - 1.12, D - 1.3, gz),
            (x1 - 1.12, 0.3, gz),
        ],
        0.95,
        1.3,
    )
    win = lamp("chamber", "#ffd693", 9)
    k.box(dark, -2.1, 2.1, D - 0.3, D - 0.1, gz + 0.9, gz + 2.5)
    for i in range(3):
        k.box(win, -1.95 + i * 1.33, -0.71 + i * 1.33, D - 0.34, D - 0.28, gz + 1.05, gz + 2.35)
    k.ladder(steel, x0 + 0.5, D - 1.4, z0, gz)
    # Work lamps.
    em = lamp("chamber", "#e9fff0", 60)
    for s in (-1, 1):
        for y in (1.6, 5.2, 8.8):
            x = s * (x1 - 0.55)
            k.cyl(dark, (x, y, z1 - 1.75), (x, y, z1 - 2.0), 0.2, 0.34, seg=18)
            k.cyl(em, (x, y, z1 - 2.0), (x, y, z1 - 2.03), 0.29, seg=18)
            k.cyl(em, (x, y, gz - 0.13), (x, y, gz - 0.16), 0.17, seg=14)
    # The beam. It only exists when it is on.
    beam = lamp("beam", "#8dff5a", 85, ghost=True)
    k.cyl(beam, (0, cy, top - 4.7), (0, cy, z0 + 1.25), 0.1, 0.16, seg=16)
    k.cyl(
        lamp("beam", "#8dff5a", 7, ghost=True),
        (0, cy, top - 4.6),
        (0, cy, z0 + 1.25),
        0.34,
        0.42,
        seg=24,
    )
    k.ball(lamp("beam", "#d7ffb0", 60, ghost=True), (0, cy, z0 + 1.7), 0.42, 20)
    # A kitchen counter, with the microwave nobody should touch.
    k.box(beige, x1 - 1.05, x1 - 0.1, 0.55, 2.5, z0, z0 + 0.86)
    k.box(enamel, x1 - 1.1, x1 - 0.08, 0.5, 2.55, z0 + 0.86, z0 + 0.92)
    k.box(enamel, x1 - 0.85, x1 - 0.2, 0.75, 1.55, z0 + 0.92, z0 + 1.36)
    k.box(lamp("chamber", "#ffb85c", 10), x1 - 0.86, x1 - 0.84, 0.85, 1.3, z0 + 1.0, z0 + 1.28)
    k.cyl(red, (x1 - 0.6, 2.05, z0 + 0.92), (x1 - 0.6, 2.05, z0 + 1.12), 0.16, 0.13, seg=16)
    k.person(-2.3, 1.7, z0, orange, dark, skin_b, hair_b, -0.5, arm=1)
    k.person(x0 + 0.6, 3.0, gz, coat, navy, skin_a, hair_a, -1.2)
    k.build()


def biodome():
    """The kids' room: small wild things under glass."""
    k = Kit("biodome")
    r = ROOMS["biodome"]
    x0, x1, z0, z1 = r
    rnd = seeded(12)
    shell(k, r, beige, tan_dado, floor_tan, 1.2)
    cx, cy, R = (x0 + x1) / 2 + 0.6, 4.6, 3.55
    k.cyl(concrete, (cx, cy, z0), (cx, cy, z0 + 0.55), R + 0.14, seg=48)
    k.cyl(soil, (cx, cy, z0 + 0.5), (cx, cy, z0 + 0.62), R - 0.1, seg=48)
    base = z0 + 0.55
    # The dome: panes and white ribs.
    k.ball(dome_pane, (cx, cy, base), R, 40, 1.12, half=True)
    for i in range(8):
        a = math.pi * i / 8
        pts = []
        for j in range(19):
            q = math.pi * j / 18
            pts.append(
                (
                    cx + math.cos(q) * math.cos(a) * R,
                    cy + math.cos(q) * math.sin(a) * R,
                    base + math.sin(q) * R * 1.12,
                )
            )
        for a_, b_ in zip(pts, pts[1:]):
            k.cyl(enamel, a_, b_, 0.05, seg=8)
    for h in (0.35, 0.68):
        q = math.asin(h)
        k.ring(enamel, (cx, cy, base + h * R * 1.12), math.cos(q) * R, 0.045, seg=48, sides=8)

    def tree(x, y, h, m, s):
        k.cyl(wood, (x, y, base), (x + 0.08, y, base + h), 0.09, 0.05, seg=8)
        for _ in range(60):
            a, q = rnd.random() * 6.3, math.sqrt(rnd.random())
            up = (rnd.random() - 0.3) * s * (1.25 - q * 0.6)
            k.ball(
                m,
                (x + math.cos(a) * s * q, y + math.sin(a) * s * q, base + h + up),
                s * (0.16 + rnd.random() * 0.12),
                12,
                0.85,
            )

    tree(cx - 1.3, cy + 0.4, 1.7, leaf, 0.95)
    tree(cx + 1.2, cy + 0.9, 2.1, leaf3, 0.85)
    tree(cx + 0.2, cy + 1.7, 1.4, leaf2, 0.75)
    for _ in range(46):
        a, q = rnd.random() * 6.3, math.sqrt(rnd.random()) * (R - 0.6)
        x, y = cx + math.cos(a) * q, cy + math.sin(a) * q
        m = rnd.choice([leaf, leaf2, leaf3])
        for j in range(5):
            b = rnd.random() * 6.3
            h = 0.3 + rnd.random() * 0.55
            k.cyl(
                m,
                (x, y, base),
                (x + math.cos(b) * h * 0.6, y + math.sin(b) * h * 0.6, base + h),
                0.055,
                0.008,
                seg=6,
            )
    # Something is growing. Nobody has asked what.
    for x, y, h in (
        (cx - 0.2, cy - 2.0, 0.62),
        (cx + 0.25, cy - 2.2, 0.42),
        (cx - 0.5, cy - 2.25, 0.36),
    ):
        k.cyl(cloth_w, (x, y, base), (x, y, base + h), 0.07, 0.05, seg=10)
        k.ball(orange, (x, y, base + h), 0.2, 14, 0.7, half=True)
    # Grow lamps hang inside the crown.
    em = lamp("biodome", "#ffe9b8", 55)
    for s in (-1.5, 0, 1.5):
        k.cyl(dark, (cx + s, cy, base + 2.95), (cx + s, cy, base + 3.12), 0.36, 0.14, seg=20)
        k.cyl(em, (cx + s, cy, base + 2.95), (cx + s, cy, base + 2.93), 0.31, seg=20)
    # Outside the glass: a bench, crates, and a low shelf of pots.
    tubes(k, "biodome", (x0, x0 + 3.4, z0, z1), "#fff0cf", 22, 1, (2.6, 6.2), length=1.5)
    k.box(wood, x0 + 0.3, x0 + 2.1, 7.6, 8.3, z0 + 0.8, z0 + 0.88)
    for i in range(4):
        k.cyl(
            orange,
            (x0 + 0.55 + i * 0.45, 7.95, z0 + 0.88),
            (x0 + 0.55 + i * 0.45, 7.95, z0 + 1.1),
            0.1,
            0.14,
            seg=12,
        )
        k.ball(rnd.choice([leaf, leaf2]), (x0 + 0.55 + i * 0.45, 7.95, z0 + 1.28), 0.19, 10)
    for i, (m, w) in enumerate(((cloth_b, 0.5), (cloth_c, 0.4), (cloth_a, 0.32))):
        k.box(
            m,
            x0 + 0.9 - w / 2,
            x0 + 0.9 + w / 2,
            1.3,
            1.3 + w,
            z0 + [0, 0.5, 0.9][i],
            z0 + [0.5, 0.9, 1.22][i],
            rot=0.2 * i,
        )
    k.person(x0 + 2.15, 2.4, z0, cloth_c, navy, skin_a, hair_a, 0.8, h=1.05, arm=1)
    k.person(x0 + 1.75, 4.2, z0, coat, dark, skin_b, hair_b, 0.9)
    door(k, x0 + 2.9, 8.45, z0, orange)
    k.build()


def machines():
    """The laundry: a hall of enormous front loaders."""
    k = Kit("machines")
    r = ROOMS["machines"]
    x0, x1, z0, z1 = r
    shell(k, r, beige, tan_dado, floor_red, 1.4)
    tubes(k, "machines", r, "#fff4dc", 30, 3, (2.2, 5.0))
    n = 4
    w = 2.3
    eye = lamp("machines", "#ffcf87", 6)
    for i in range(n):
        cx = x0 + 1.6 + i * (x1 - x0 - 3.2) / (n - 1)
        k.box(enamel, cx - w / 2, cx + w / 2, 5.2, 7.9, z0 + 0.15, z0 + 3.1)
        k.box(grey, cx - w / 2, cx + w / 2, 5.3, 7.9, z0, z0 + 0.15)
        k.ring(steel, (cx, 5.14, z0 + 1.45), 0.82, 0.12, "y", 40, 10)
        k.cyl(screen_off, (cx, 5.18, z0 + 1.45), (cx, 5.1, z0 + 1.45), 0.74, seg=40)
        # Washing, mid tumble.
        for j, m in enumerate((cloth_a, cloth_b, cloth_w, cloth_c)):
            a = 0.9 * j + i * 1.3
            k.ball(m, (cx + math.cos(a) * 0.36, 5.1, z0 + 1.32 + math.sin(a) * 0.3), 0.27, 12, 0.8)
        k.box(
            orange if i == 1 else green_dado,
            cx - w / 2 + 0.05,
            cx + w / 2 - 0.05,
            5.14,
            5.22,
            z0 + 2.55,
            z0 + 2.98,
        )
        k.box(eye, cx + 0.55, cx + 0.85, 5.1, 5.16, z0 + 2.7, z0 + 2.84)
        for b in range(3):
            k.cyl(
                steel,
                (cx - 0.8 + b * 0.32, 5.14, z0 + 2.77),
                (cx - 0.8 + b * 0.32, 5.04, z0 + 2.77),
                0.1,
                seg=16,
            )
        # Vents up to the main duct.
        k.pipe(steel, [(cx, 6.8, z0 + 3.1), (cx, 6.8, z1 - 0.9)], 0.2, 16)
    k.pipe(steel, [(x0, 6.8, z1 - 0.85), (x1, 6.8, z1 - 0.85)], 0.36, 20)
    for i in range(6):
        k.flange(steel, (x0 + 1 + i * 2, 6.8, z1 - 0.85), 0.41, 0, 0.05)
    k.pipe(orange, [(x0, 8.1, z0 + 4.1), (x1, 8.1, z0 + 4.1)], 0.09)
    k.pipe(navy, [(x0, 8.1, z0 + 3.8), (x1, 8.1, z0 + 3.8)], 0.09)
    # Trolleys of clean sheets.
    for cx, y, m, a in ((x0 + 2.4, 2.4, cloth_w, 0.25), (x1 - 3.0, 1.8, cloth_b, -0.2)):
        k.box(steel, cx - 0.7, cx + 0.7, y - 0.4, y + 0.4, z0 + 0.25, z0 + 0.3, rot=a)
        for sx in (-0.6, 0.6):
            for sy in (-0.32, 0.32):
                k.cyl(
                    black,
                    (cx + sx, y + sy - 0.03, z0 + 0.1),
                    (cx + sx, y + sy + 0.03, z0 + 0.1),
                    0.1,
                    seg=12,
                )
        k.box(cloth_w, cx - 0.66, cx + 0.66, y - 0.36, y + 0.36, z0 + 0.3, z0 + 0.85, rot=a)
        for j in range(3):
            k.box(
                m,
                cx - 0.5,
                cx + 0.5,
                y - 0.28,
                y + 0.28,
                z0 + 0.86 + j * 0.13,
                z0 + 0.98 + j * 0.13,
                rot=a + (j - 1) * 0.06,
            )
    k.box(yellow, x0 + 0.2, x1 - 0.2, 4.45, 4.55, z0, z0 + 0.012)
    k.person(x0 + 4.4, 3.5, z0, navy, dark, skin_b, hair_a, 2.7, arm=-1)
    k.person(x1 - 1.6, 3.2, z0, coat, navy, skin_a, hair_b, -0.8)
    k.build()


def water():
    m = bpy.data.materials.new("water")
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    out = nt.nodes["Material Output"]
    f = nt.nodes.new("ShaderNodeBsdfRefraction")
    f.inputs["IOR"].default_value = 1.12
    f.inputs["Color"].default_value = srgb("#bfeeee")
    g = nt.nodes.new("ShaderNodeBsdfGlossy")
    g.inputs["Roughness"].default_value = 0.03
    w = nt.nodes.new("ShaderNodeLayerWeight")
    w.inputs["Blend"].default_value = 0.25
    mx = nt.nodes.new("ShaderNodeMixShader")
    n = nt.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value = 1.6
    n.inputs["Detail"].default_value = 3
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    b = nt.nodes.new("ShaderNodeBump")
    b.inputs["Strength"].default_value = 0.35
    b.inputs["Distance"].default_value = 0.12
    L = nt.links.new
    L(geo.outputs["Position"], n.inputs["Vector"])
    L(n.outputs["Fac"], b.inputs["Height"])
    L(b.outputs["Normal"], g.inputs["Normal"])
    L(b.outputs["Normal"], f.inputs["Normal"])
    L(w.outputs["Fresnel"], mx.inputs[0])
    L(f.outputs[0], mx.inputs[1])
    L(g.outputs[0], mx.inputs[2])
    L(mx.outputs[0], out.inputs["Surface"])
    a = nt.nodes.new("ShaderNodeVolumeAbsorption")
    a.inputs["Color"].default_value = srgb("#5fd0d2")
    a.inputs["Density"].default_value = 0.16
    L(a.outputs[0], out.inputs["Volume"])
    from kit import MATS

    MATS["water"] = m
    return m


def coolant():
    """The bathroom: the coolant reserve."""
    k = Kit("coolant")
    r = ROOMS["coolant"]
    x0, x1, z0, z1 = r
    shell(k, r, white_tile, blue_dado, white_tile, 0.7 + 1.9)
    # A raised deck round a deep tank. The slice runs through the water.
    deck = z0 + 2.3
    tx0, tx1 = x0 + 1.9, x1 - 2.6
    k.box(blue_dado, x0, tx0, 0.05, 8.4, z0, deck)
    k.box(blue_dado, tx1, x1, 0.05, 8.4, z0, deck)
    k.box(blue_dado, tx0, tx1, 6.6, 8.4, z0, deck)
    for a, b, c, d in (
        (x0, tx0 + 0.08, 0.02, 8.4),
        (tx1 - 0.08, x1, 0.02, 8.4),
        (tx0, tx1, 6.5, 8.4),
    ):
        k.box(white_tile, a, b, c, d, deck, deck + 0.1)
    lamp_w = lamp("coolant", "#7df0ee", 24)
    for i in range(3):
        x = tx0 + 1.0 + i * (tx1 - tx0 - 2) / 2
        k.cyl(steel, (x, 6.6, z0 + 0.8), (x, 6.5, z0 + 0.8), 0.32, seg=24)
        k.cyl(lamp_w, (x, 6.52, z0 + 0.8), (x, 6.47, z0 + 0.8), 0.25, seg=24)
    # Racks standing in the tank.
    for i in range(4):
        x = tx0 + 0.9 + i * (tx1 - tx0 - 1.8) / 3
        k.cyl(enamel, (x, 3.7, z0), (x, 3.7, z0 + 1.45), 0.3, seg=24)
        k.cyl(orange, (x, 3.7, z0 + 1.45), (x, 3.7, z0 + 1.6), 0.33, seg=24)
    w = Kit("water", bevel=0)
    w.box(water(), tx0 + 0.005, tx1 - 0.005, 0.12, 6.6, z0 + 0.005, deck - 0.25)
    w.build()
    k.rail(
        yellow,
        [
            (tx0 - 0.05, 0.3, deck + 0.1),
            (tx0 - 0.05, 6.6, deck + 0.1),
            (tx1 + 0.05, 6.6, deck + 0.1),
            (tx1 + 0.05, 0.3, deck + 0.1),
        ],
        0.9,
        1.4,
    )
    k.ladder(steel, tx0 + 0.35, 6.2, z0 + 0.5, deck + 1.0)
    # Tanks and pipes on the right.
    for y in (3.4, 6.2):
        k.cyl(enamel, (x1 - 1.2, y, deck + 0.1), (x1 - 1.2, y, z1 - 0.9), 0.85, seg=36)
        k.ball(enamel, (x1 - 1.2, y, z1 - 0.9), 0.85, 28, 0.45, half=True)
        k.cyl(navy, (x1 - 1.2, y, deck + 0.9), (x1 - 1.2, y, deck + 1.15), 0.87, seg=36)
    k.pipe(
        navy,
        [(x1 - 2.0, 3.4, deck + 0.6), (tx1 - 0.6, 3.4, deck + 0.6), (tx1 - 0.6, 3.4, deck - 0.8)],
        0.13,
    )
    k.pipe(enamel, [(x0, 7.7, z1 - 0.7), (x1 - 1.2, 7.7, z1 - 0.7)], 0.17)
    k.pipe(navy, [(x0 + 0.7, 7.7, deck), (x0 + 0.7, 7.7, z1 - 0.7)], 0.17)
    k.ring(red, (x0 + 0.7, 7.42, deck + 1.2), 0.26, 0.035, "y", 24, 8)
    k.cyl(steel, (x0 + 0.7, 7.42, deck + 1.2), (x0 + 0.7, 7.7, deck + 1.2), 0.035, seg=8)
    # A shower, because it is also the bathroom.
    k.box(dome_pane, x0 + 0.1, x0 + 0.14, 2.0, 3.9, deck + 0.1, deck + 2.1)
    k.pipe(
        steel,
        [(x0 + 0.05, 3.0, deck + 1.0), (x0 + 0.05, 3.0, deck + 2.3), (x0 + 0.6, 3.0, deck + 2.3)],
        0.035,
        8,
    )
    k.cyl(steel, (x0 + 0.6, 3.0, deck + 2.3), (x0 + 0.6, 3.0, deck + 2.22), 0.06, 0.15, seg=16)
    tubes(k, "coolant", r, "#e6fffb", 17, 3, (2.4, 5.4))
    k.person(x0 + 1.1, 5.2, deck + 0.1, yellow, navy, skin_b, hair_a, -0.9, arm=1)
    k.build()


def wheel(k, x, y, z, r=0.42, w=0.28):
    k.cyl(black, (x, y - w / 2, z), (x, y + w / 2, z), r, seg=24)
    k.cyl(steel, (x, y - w / 2 - 0.01, z), (x, y + w / 2 + 0.01, z), r * 0.55, seg=16)


def truck(k, x, y, z, body, turn=0, lit=None):
    """A square old four by four, side on. Scaled as a model maker would."""
    L = 4.3
    k.box(body, x - L / 2, x + L / 2, y, y + 1.8, z + 0.5, z + 1.15)
    k.box(body, x - L / 2 + 0.05, x + 0.75, y + 0.1, y + 1.7, z + 1.15, z + 1.85)
    k.box(enamel, x - L / 2 + 0.02, x + 0.8, y + 0.06, y + 1.74, z + 1.85, z + 1.93)
    for a, b in ((-1.95, -1.2), (-1.1, -0.3), (-0.2, 0.65)):
        k.box(screen_off, x + a, x + b, y + 0.07, y + 1.73, z + 1.22, z + 1.75)
    k.box(orange, x - L / 2 - 0.004, x + L / 2 + 0.004, y - 0.006, y + 1.806, z + 0.82, z + 0.94)
    k.box(dark, x - L / 2 - 0.12, x + L / 2 + 0.12, y - 0.03, y + 1.83, z + 0.42, z + 0.58)
    for s in (-1.32, 1.38):
        for yy in (y + 0.1, y + 1.7):
            wheel(k, x + s, yy, z + 0.42)
    if lit:
        for yy in (y + 0.3, y + 1.5):
            k.cyl(lit, (x + L / 2, yy, z + 0.85), (x + L / 2 + 0.05, yy, z + 0.85), 0.13, seg=14)


def motorpool():
    """The garage."""
    k = Kit("motorpool")
    r = ROOMS["motorpool"]
    x0, x1, z0, z1 = r
    shell(k, r, beige, green_dado, floor_grey, 1.5)
    tubes(k, "motorpool", r, "#fff3d8", 30, 4, (2.2, 5.4))
    # A roller door and its painted edge.
    k.box(grey, x0 + 1.0, x0 + 5.2, 8.3, 8.45, z0, z0 + 3.4)
    for i in range(11):
        k.box(steel, x0 + 1.0, x0 + 5.2, 8.26, 8.31, z0 + 0.1 + i * 0.3, z0 + 0.3 + i * 0.3)
    for i in range(12):
        k.box(
            yellow if i % 2 else black,
            x0 + 1.0 + i * 0.35,
            x0 + 1.35 + i * 0.35,
            8.2,
            8.32,
            z0 + 3.4,
            z0 + 3.62,
        )
    truck(k, x0 + 3.4, 3.2, z0, enamel)
    truck(k, x0 + 9.0, 4.4, z0 + 0.9, yellow)
    # The second truck is up on a lift.
    for dx in (-1.4, 1.4):
        k.box(dark, x0 + 9.0 + dx - 0.18, x0 + 9.0 + dx + 0.18, 5.0, 5.6, z0, z0 + 1.35)
    k.box(red, x0 + 6.8, x0 + 11.2, 4.7, 5.9, z0 + 1.28, z0 + 1.38)
    # The crane.
    k.box(yellow, x0, x1, 2.4, 2.7, z1 - 0.75, z1 - 0.42)
    k.box(dark, x0 + 6.0, x0 + 6.9, 2.2, 2.9, z1 - 1.05, z1 - 0.7)
    k.cyl(black, (x0 + 6.45, 2.55, z1 - 1.05), (x0 + 6.45, 2.55, z1 - 2.5), 0.02, seg=6)
    k.ring(orange, (x0 + 6.45, 2.55, z1 - 2.66), 0.14, 0.04, "y", 16, 8, -2.4, 1.6)
    # The bench, tyres and drums.
    k.box(wood, x1 - 2.8, x1 - 0.2, 7.5, 8.3, z0 + 0.86, z0 + 0.94)
    k.box(red, x1 - 2.7, x1 - 1.5, 7.6, 8.3, z0, z0 + 0.86)
    for i in range(3):
        k.box(steel, x1 - 2.6, x1 - 1.6, 7.57, 7.61, z0 + 0.15 + i * 0.24, z0 + 0.2 + i * 0.24)
    for i in range(3):
        k.ring(black, (x0 + 0.75, 1.2, z0 + 0.14 + i * 0.26), 0.3, 0.13, "z", 24, 10)
    for i, m in enumerate((navy, orange, navy)):
        k.cyl(
            m,
            (x1 - 0.6 - i * 0.68, 1.5 + (i % 2) * 0.5, z0),
            (x1 - 0.6 - i * 0.68, 1.5 + (i % 2) * 0.5, z0 + 0.88),
            0.29,
            seg=24,
        )
        for h in (0.3, 0.58):
            k.ring(m, (x1 - 0.6 - i * 0.68, 1.5 + (i % 2) * 0.5, z0 + h), 0.29, 0.018, "z", 24, 6)
    k.person(x0 + 7.0, 3.4, z0, orange, dark, skin_a, hair_a, -0.4, arm=1)
    extinguisher(k, x0 + 0.3, 7.9, z0 + 0.8)
    k.build()


def bunks():
    """The bedrooms."""
    k = Kit("bunks")
    r = ROOMS["bunks"]
    x0, x1, z0, z1 = r
    shell(k, r, seafoam, navy, floor_tan, 1.3)
    em = lamp("bunks", "#ffc478", 34)
    n = 3
    for i in range(n):
        cx = x0 + 1.55 + i * 2.75
        for lv in range(2):
            z = z0 + 0.45 + lv * 1.75
            m = (cloth_a, cloth_b, cloth_c, cloth_b, cloth_c, cloth_a)[i * 2 + lv]
            k.box(enamel, cx - 1.05, cx + 1.05, 6.6, 8.2, z - 0.12, z)
            k.box(cloth_w, cx - 1.0, cx + 1.0, 6.65, 8.15, z, z + 0.2)
            k.box(m, cx - 0.45, cx + 1.02, 6.6, 8.17, z + 0.06, z + 0.29)
            k.box(cloth_w, cx - 0.95, cx - 0.5, 6.95, 7.9, z + 0.2, z + 0.34)
            k.cyl(dark, (cx - 0.72, 8.4, z + 0.95), (cx - 0.72, 8.1, z + 0.95), 0.03, seg=8)
            k.cyl(em, (cx - 0.72, 8.12, z + 1.02), (cx - 0.72, 8.12, z + 0.84), 0.09, 0.17, seg=16)
        for sx in (-1.05, 1.05):
            for y in (6.62, 8.18):
                k.cyl(enamel, (cx + sx, y, z0), (cx + sx, y, z0 + 2.9), 0.045, seg=10)
        k.ladder(enamel, cx + 0.72, 6.52, z0, z0 + 2.9, 0.36)
    # Lockers down the right, a rug, a game on the floor.
    for i in range(4):
        y = 1.2 + i * 1.15
        k.box(
            (green_dado, orange, green_dado, green_dado)[i],
            x1 - 0.75,
            x1 - 0.05,
            y,
            y + 1.05,
            z0,
            z0 + 2.1,
        )
        k.box(dark, x1 - 0.77, x1 - 0.74, y + 0.3, y + 0.75, z0 + 1.6, z0 + 1.64)
        k.box(dark, x1 - 0.77, x1 - 0.74, y + 0.3, y + 0.75, z0 + 1.72, z0 + 1.76)
    k.cyl(cloth_b, (x0 + 4.4, 3.6, z0), (x0 + 4.4, 3.6, z0 + 0.03), 1.5, seg=48)
    k.cyl(cloth_w, (x0 + 4.4, 3.6, z0 + 0.03), (x0 + 4.4, 3.6, z0 + 0.04), 1.2, seg=48)
    k.cyl(cloth_a, (x0 + 4.4, 3.6, z0 + 0.04), (x0 + 4.4, 3.6, z0 + 0.05), 0.75, seg=48)
    rnd = seeded(3)
    for _ in range(12):
        x, y = x0 + 3.6 + rnd.random() * 1.6, 3.0 + rnd.random() * 1.1
        s = 0.07 + rnd.random() * 0.06
        k.box(
            rnd.choice([red, yellow, navy, leaf]),
            x - s,
            x + s,
            y - s,
            y + s,
            z0 + 0.04,
            z0 + 0.04 + s * 2,
            rot=rnd.random(),
        )
    k.box(wood, x0 + 0.2, x0 + 1.7, 2.2, 3.0, z0 + 0.72, z0 + 0.8)
    for sx in (0.3, 1.6):
        k.box(wood, x0 + sx - 0.04, x0 + sx + 0.04, 2.25, 2.95, z0, z0 + 0.72)
    k.cyl(dark, (x0 + 0.5, 2.7, z0 + 0.8), (x0 + 0.5, 2.7, z0 + 1.25), 0.02, seg=8)
    k.cyl(em, (x0 + 0.5, 2.7, z0 + 1.18), (x0 + 0.5, 2.7, z0 + 1.38), 0.17, 0.09, seg=16)
    k.box(enamel, x0 + 0.95, x0 + 1.35, 2.4, 2.75, z0 + 0.8, z0 + 0.83, rot=0.2)
    tubes(k, "bunks", r, "#ffe3b0", 11, 2, (3.2,), length=2.1)
    k.person(x0 + 3.2, 2.9, z0 + 0.02, cloth_c, navy, skin_a, hair_a, 0.6, h=1.1)
    k.person(x0 + 5.6, 3.1, z0 + 0.02, cloth_b, dark, skin_b, hair_b, 1.0, h=0.95, arm=-1)
    k.build()


def archive():
    """Everything else: the stores."""
    k = Kit("archive")
    r = ROOMS["archive"]
    x0, x1, z0, z1 = r
    rnd = seeded(8)
    shell(k, r, beige, tan_dado, floor_green, 1.2)
    tubes(k, "archive", r, "#ffe9c4", 26, 2, (1.8, 4.6), length=2.0)
    for row, y in enumerate((7.4, 4.9)):
        a, b = x0 + 0.35, x1 - (0.35 if row == 0 else 3.6)
        for lv in range(5 if row == 0 else 4):
            z = z0 + 0.12 + lv * 0.92
            k.box(steel, a, b, y, y + 0.8, z, z + 0.05)
            x = a + 0.12
            while x < b - 0.6:
                w = 0.42 + rnd.random() * 0.25
                if rnd.random() < 0.88:
                    m = rnd.choice([card2, card2, card, card, green_dado, orange, navy])
                    k.box(m, x, x + w, y + 0.06, y + 0.7, z + 0.05, z + 0.42 + rnd.random() * 0.3)
                    k.box(
                        enamel, x + w * 0.28, x + w * 0.72, y + 0.045, y + 0.07, z + 0.2, z + 0.32
                    )
                x += w + 0.05
        n = 4 if row == 0 else 3
        for i in range(n):
            x = a + (b - a) * i / (n - 1)
            k.box(dark, x - 0.03, x + 0.03, y, y + 0.05, z0, z0 + 4.3 - row * 0.8)
    # A crate that ought to be labelled.
    cx = x1 - 1.7
    k.box(wood, cx - 0.75, cx + 0.75, 2.2, 3.7, z0, z0 + 1.35, rot=0.15)
    for h in (0.12, 1.2):
        k.box(tan_dado, cx - 0.78, cx + 0.78, 2.17, 3.73, z0 + h - 0.08, z0 + h + 0.08, rot=0.15)
    k.box(wood, cx - 0.45, cx + 0.45, 2.5, 3.4, z0 + 1.35, z0 + 2.05, rot=-0.2)
    k.ladder(yellow, x0 + 1.4, 4.4, z0, z0 + 3.4, 0.5)
    k.box(black, x0 + 2.6, x0 + 3.5, 1.6, 2.1, z0 + 0.3, z0 + 0.36)
    k.cyl(black, (x0 + 2.7, 1.6, z0 + 0.12), (x0 + 2.7, 2.1, z0 + 0.12), 0.12, seg=12)
    k.box(card, x0 + 2.75, x0 + 3.45, 1.65, 2.05, z0 + 0.36, z0 + 0.95)
    k.person(x0 + 2.2, 1.85, z0, coat, dark, skin_a, hair_a, -1.4, arm=1)
    k.build()


def tunnel():
    """The week: one long platform with seven bays."""
    k = Kit("tunnel")
    z0, z1 = TUNNEL[2], TUNNEL[3]
    D = 6.2
    em = lamp("tunnel", "#fff2d2", 30)
    for x0, x1 in SPANS:
        k.box(concrete, x0, x1, 0, D, z0 - 0.4, z0)
        if x0 < SHAFT[0]:
            k.box(concrete, x0, SHAFT[0] - 0.3, 0, D, z1, z1 + 0.4)
            k.box(concrete, SHAFT[1] + 0.3, x1, 0, D, z1, z1 + 0.4)
            k.box(concrete, SHAFT[0] - 0.3, SHAFT[1] + 0.3, 2.6, D, z1, z1 + 0.4)
        else:
            k.box(concrete, x0, x1, 0, D, z1, z1 + 0.4)
        k.box(white_tile, x0, x1, D, D + 0.3, z0, z1)
        # The platform, its edge line, and the painted route on the wall.
        k.box(floor_grey, x0, x1, 3.5, D, z0, z0 + 0.95)
        k.box(yellow, x0, x1, 3.52, 3.8, z0 + 0.95, z0 + 0.965)
        k.box(orange, x0, x1, D - 0.03, D, z0 + 2.1, z0 + 2.36)
        k.box(green_dado, x0, x1, D - 0.02, D, z0 + 0.95, z0 + 1.75)
        # The overhead beam the tram hangs from.
        k.box(dark, x0, x1, 1.55, 1.95, z1 - 0.42, z1 - 0.1)
        k.box(steel, x0, x1, 1.4, 2.1, z1 - 0.5, z1 - 0.42)
        k.pipe(navy, [(x0, 5.7, z1 - 0.35), (x1, 5.7, z1 - 0.35)], 0.1)
        # The end walls at the silo.
        for a in (x0, x1):
            if abs(a) < 60:
                k.box(concrete, a - 0.05, a + 0.05, 0, D, z0, z1)
    for i in range(-14, 15):
        x = i * BAY
        if SILO[0] - BAY / 2 < x < SILO[1] + BAY / 2:
            continue
        e = x + BAY / 2
        # A pier between bays, front and back.
        k.box(concrete, e - 0.28, e + 0.28, 5.5, D, z0 + 0.95, z1)
        if not SHAFT[0] - 0.5 < e < SHAFT[1] + 0.5:
            k.box(concrete, e - 0.22, e + 0.22, 0.15, 6.2, z1 - 0.3, z1)
        k.box(enamel, x - 1.4, x + 1.4, 4.55, 4.85, z1 - 0.22, z1 - 0.1)
        k.box(em, x - 1.34, x + 1.34, 4.6, 4.8, z1 - 0.26, z1 - 0.21)
        k.box(wood, x - 0.9, x + 0.9, 5.5, 5.9, z0 + 1.38, z0 + 1.45)
        for s in (-0.7, 0.7):
            k.box(dark, x + s - 0.04, x + s + 0.04, 5.55, 5.85, z0 + 0.95, z0 + 1.38)
    k.build()


def shaft():
    k = Kit("shaft")
    x0, x1, z0, z1 = SHAFT
    D = 2.6
    k.box(concrete, x0 - 0.3, x0, 0, D, z0 - 0.4, z1)
    k.box(concrete, x1, x1 + 0.3, 0, D, z0 - 0.4, z1)
    k.box(concrete, x0, x1, D, D + 0.3, z0, z1)
    for s in (x0 + 0.22, x1 - 0.22):
        k.box(steel, s - 0.05, s + 0.05, 1.2, 1.3, z0, z1 + 3.2)
    k.ladder(yellow, x0 + 1.0, D - 0.15, z0, z1, 0.5)
    em = lamp("standby", "#ff8a3c", 2)
    z = z0 + 1.2
    while z < z1:
        k.box(dark, x0 + 0.22, x1 - 0.22, 2.3, 2.45, z, z + 0.08)
        k.box(em, x1 - 0.2, x1 - 0.08, 1.7, 1.95, z + 0.5, z + 0.8)
        z += 3.4
    # The lift, waiting at the top.
    k.box(orange, x0 + 0.3, x1 - 0.3, 0.6, 2.2, z1 - 2.6, z1 - 2.5)
    k.box(orange, x0 + 0.3, x1 - 0.3, 0.6, 2.2, z1 - 0.3, z1 - 0.2)
    for s in (x0 + 0.33, x1 - 0.33):
        k.box(orange, s - 0.03, s + 0.03, 0.6, 2.2, z1 - 2.5, z1 - 0.3)
    for s in (0.75, 1.25):
        k.cyl(black, (x0 + s, 1.4, z1 - 0.2), (x0 + s, 1.4, z1 + 3.0), 0.025, seg=6)
    # The headframe.
    k.box(concrete, x0 - 0.5, x1 + 0.5, -0.02, 3.4, z1 + 3.0, z1 + 3.35)
    for x in (x0 - 0.35, x1 + 0.35):
        for y in (0.2, 3.1):
            k.box(enamel, x - 0.12, x + 0.12, y - 0.12, y + 0.12, z1, z1 + 3.0)
    k.cyl(orange, ((x0 + x1) / 2, 1.2, z1 + 3.9), ((x0 + x1) / 2, 1.6, z1 + 3.9), 0.55, seg=32)
    k.build()


def silo():
    """A plan: an event with a date, so it stands on the pad and counts down."""
    k = Kit("silo")
    x0, x1, z0, z1 = SILO
    cx, R = (x0 + x1) / 2, (x1 - x0) / 2
    seg = 28
    for i in range(seg):
        a, b = math.pi * i / seg, math.pi * (i + 1) / seg
        p = [
            (cx - math.cos(a) * R, math.sin(a) * R * 0.95),
            (cx - math.cos(b) * R, math.sin(b) * R * 0.95),
        ]
        q = [
            (cx - math.cos(a) * (R + 0.35), math.sin(a) * (R + 0.35)),
            (cx - math.cos(b) * (R + 0.35), math.sin(b) * (R + 0.35)),
        ]
        vs = [
            (*p[0], z0),
            (*p[1], z0),
            (*p[1], z1),
            (*p[0], z1),
            (*q[0], z0),
            (*q[1], z0),
            (*q[1], z1),
            (*q[0], z1),
        ]
        k._add(concrete, vs, [(0, 3, 2, 1), (4, 5, 6, 7), (3, 7, 6, 2), (0, 1, 5, 4)])
    k.box(concrete, x0 - 0.3, x1 + 0.3, 0, R, z0 - 0.4, z0)
    for z in (z0 + 5.2, z0 + 10.4, z0 + 15.6):
        k.ring(steel, (cx, 0, z), R - 0.05, 0.12, "z", 30, 8, 0, math.pi)
        k.ring(yellow, (cx, 0, z + 0.95), R - 0.85, 0.035, "z", 30, 6, 0.25, math.pi - 0.25)
        for i in range(11):
            a = 0.25 + (math.pi - 0.5) * i / 10
            k.cyl(
                yellow,
                (cx + math.cos(a) * (R - 0.85), math.sin(a) * (R - 0.85), z),
                (cx + math.cos(a) * (R - 0.85), math.sin(a) * (R - 0.85), z + 0.95),
                0.03,
                seg=6,
            )
        for i in range(20):
            a0, a1 = math.pi * i / 20, math.pi * (i + 1) / 20
            q = [
                (cx + math.cos(t) * rr, math.sin(t) * rr * 0.97, z)
                for rr, t in ((R, a0), (R, a1), (R - 0.9, a1), (R - 0.9, a0))
            ]
            k._add(dark, q, [(0, 1, 2, 3)])
    # The rocket.
    ry = 1.55
    b = z0 + 2.6
    k.cyl(dark, (cx, ry, b - 1.0), (cx, ry, b), 0.75, 0.5, seg=32)
    k.cyl(enamel, (cx, ry, b), (cx, ry, b + 11.5), 1.2, seg=48)
    k.cyl(orange, (cx, ry, b + 1.6), (cx, ry, b + 2.5), 1.21, seg=48)
    k.cyl(orange, (cx, ry, b + 8.7), (cx, ry, b + 9.0), 1.21, seg=48)
    k.cyl(black, (cx, ry, b + 5.2), (cx, ry, b + 5.5), 1.21, seg=48)
    k.cyl(enamel, (cx, ry, b + 11.5), (cx, ry, b + 12.6), 1.2, 0.85, seg=48)
    k.cyl(orange, (cx, ry, b + 12.6), (cx, ry, b + 14.6), 0.85, 0.12, seg=48)
    for a in (0, math.pi / 2, math.pi, -math.pi / 2):
        k.box(
            orange,
            cx + 1.1,
            cx + 2.0,
            ry - 0.05,
            ry + 0.05,
            b - 0.7,
            b + 1.5,
            rot=a,
            at=(cx, ry, b),
        )
    # The gantry.
    gx = x1 - 0.95
    for x in (gx - 0.45, gx + 0.45):
        k.box(red, x - 0.06, x + 0.06, 1.9, 2.02, z0, z1 + 1.4)
    z = z0
    while z < z1 + 1.2:
        k.box(red, gx - 0.45, gx + 0.45, 1.92, 2.0, z, z + 0.08)
        k.cyl(red, (gx - 0.45, 1.96, z), (gx + 0.45, 1.96, z + 1.2), 0.035, seg=6)
        z += 1.2
    for z in (b + 4.2, b + 9.6):
        k.box(yellow, cx + 1.15, gx - 0.4, 1.6, 2.1, z, z + 0.1)
    em = lamp("silo", "#fff0cf", 60)
    for z in (z0 + 4.8, z0 + 10.0, z0 + 15.2, z0 + 20.6):
        for a in (0.45, 1.25, 1.9, 2.7):
            p = (cx + math.cos(a) * (R - 0.25), math.sin(a) * (R - 0.35), z)
            k.ball(em, p, 0.16, 12)
    # The pad and its two doors, open.
    k.box(concrete, x0 - 1.0, x0, 0.02, R + 0.8, z1 - 0.2, z1 + 0.22)
    k.box(concrete, x1, x1 + 1.0, 0.02, R + 0.8, z1 - 0.2, z1 + 0.22)
    for s, x in ((-1, x0 - 0.9), (1, x1 + 0.9)):
        k.box(grey, min(x, x + s * 3.2), max(x, x + s * 3.2), 0.2, R + 0.4, z1 + 0.24, z1 + 0.5)
        for i in range(8):
            a = x + s * 0.4 * i
            k.box(
                yellow if i % 2 else black,
                min(a, a + s * 0.4),
                max(a, a + s * 0.4),
                0.17,
                0.3,
                z1 + 0.26,
                z1 + 0.48,
            )
    k.person(x0 - 1.8, 1.2, z1 + 0.5, orange, dark, skin_b, hair_a, 0.6, arm=1)
    k.build()


def topside():
    """The yard: what stands on the mesa in the sun."""
    k = Kit("topside")
    rnd = seeded(21)
    warm = lamp("topside", "#ffd08a", 46)
    red_lamp = lamp("topside", "#ff4a2a", 60)
    # The dish.
    dx, dy = -11.5, 7.5
    k.cyl(concrete, (dx, dy, -0.2), (dx, dy, 0.6), 1.9, 1.7, seg=32)
    k.cyl(enamel, (dx, dy, 0.6), (dx, dy, 2.6), 0.75, 0.6, seg=28)
    tilt = math.radians(38)
    ax = (math.sin(tilt) * 0.72, -math.sin(tilt) * 0.62, math.cos(tilt))
    n = math.sqrt(sum(c * c for c in ax))
    ax = tuple(c / n for c in ax)
    base = Vector((dx, dy, 3.0))
    axis = Vector(ax)
    u = axis.orthogonal().normalized()
    v = axis.cross(u)
    vs, fs = [], []
    rows, cols, R = 10, 48, 4.0
    for i in range(rows + 1):
        q = R * i / rows
        for j in range(cols):
            a = 2 * math.pi * j / cols
            p = base + axis * (0.3 + q * q * 0.09) + (u * math.cos(a) + v * math.sin(a)) * q
            vs.append(tuple(p))
    for i in range(rows):
        for j in range(cols):
            t = (j + 1) % cols
            fs.append((i * cols + j, i * cols + t, (i + 1) * cols + t, (i + 1) * cols + j))
    k._add(enamel, vs, fs, True)
    rim = [
        base
        + axis * (0.3 + R * R * 0.09)
        + (u * math.cos(2 * math.pi * j / cols) + v * math.sin(2 * math.pi * j / cols)) * R
        for j in range(cols)
    ]
    for j in range(cols):
        k.cyl(enamel, tuple(rim[j]), tuple(rim[(j + 1) % cols]), 0.07, seg=8)
    focus = base + axis * 3.1
    for j in range(4):
        k.cyl(enamel, tuple(rim[j * 12]), tuple(focus), 0.045, seg=8)
    k.cyl(orange, tuple(focus), tuple(focus - axis * 0.5), 0.26, 0.3, seg=18)
    k.box(grey, dx - 0.7, dx + 0.7, dy - 0.7, dy + 0.7, 2.4, 3.2)
    # The way in: a low concrete house, its door lit.
    hx = 1.5
    k.box(concrete, hx - 3.4, hx + 3.4, 2.2, 7.0, -0.3, 2.3)
    k.box(lining, hx - 3.7, hx + 3.7, 1.7, 7.3, 2.3, 2.6)
    for i in range(3):
        k.box(
            warm if i != 1 else screen_off,
            hx - 2.8 + i * 1.5,
            hx - 1.7 + i * 1.5,
            2.14,
            2.2,
            1.0,
            1.85,
        )
        k.box(enamel, hx - 2.88 + i * 1.5, hx - 1.62 + i * 1.5, 2.16, 2.22, 0.92, 1.93)
    k.box(orange, hx + 1.85, hx + 2.85, 2.12, 2.22, 0, 2.0)
    k.box(orange, hx - 3.41, hx + 3.41, 2.18, 7.02, 2.02, 2.16)
    k.box(grey, hx - 1.6, hx + 0.2, 4.2, 5.6, 2.6, 3.3)
    k.cyl(steel, (hx + 1.6, 5.0, 2.6), (hx + 1.6, 5.0, 3.5), 0.3, seg=18)
    # The mast.
    mx, my, mh = 9.6, 9.0, 12.5
    for a in range(3):
        q = 2 * math.pi * a / 3 + 0.4
        k.cyl(
            red,
            (mx + math.cos(q) * 0.75, my + math.sin(q) * 0.75, -0.2),
            (mx + math.cos(q) * 0.12, my + math.sin(q) * 0.12, mh),
            0.05,
            seg=8,
        )
    for i in range(13):
        z = i * mh / 13
        rr = 0.75 - 0.63 * z / mh
        r2 = 0.75 - 0.63 * (z + mh / 13) / mh
        for a in range(3):
            q, q2 = 2 * math.pi * a / 3 + 0.4, 2 * math.pi * (a + 1) / 3 + 0.4
            m = red if i % 4 < 2 else enamel
            k.cyl(
                m,
                (mx + math.cos(q) * rr, my + math.sin(q) * rr, z),
                (mx + math.cos(q2) * r2, my + math.sin(q2) * r2, z + mh / 13),
                0.03,
                seg=6,
            )
    k.ball(red_lamp, (mx, my, mh + 0.12), 0.16, 12)
    # The water tower.
    wx, wy = 14.8, 12.0
    for a in range(5):
        q = 2 * math.pi * a / 5
        k.cyl(
            steel,
            (wx + math.cos(q) * 1.5, wy + math.sin(q) * 1.5, -0.3),
            (wx + math.cos(q) * 1.15, wy + math.sin(q) * 1.15, 4.2),
            0.08,
            seg=8,
        )
    k.cyl(steel, (wx, wy, -0.3), (wx, wy, 4.2), 0.16, seg=12)
    k.cyl(seafoam, (wx, wy, 4.2), (wx, wy, 6.5), 1.75, seg=40)
    k.cyl(orange, (wx, wy, 5.0), (wx, wy, 5.35), 1.765, seg=40)
    k.cyl(seafoam, (wx, wy, 6.5), (wx, wy, 7.3), 1.85, 0.15, seg=40)
    # Lamp posts along the edge of the yard.
    for x in (-17.5, -5.2, 6.4, 17.3):
        k.cyl(dark, (x, 2.0, -0.2), (x, 2.0, 2.7), 0.05, seg=8)
        k.cyl(dark, (x, 2.0, 2.7), (x, 1.3, 2.85), 0.04, seg=8)
        k.cyl(dark, (x, 1.3, 2.9), (x, 1.3, 2.8), 0.1, 0.24, seg=14)
        k.cyl(warm, (x, 1.3, 2.8), (x, 1.3, 2.78), 0.2, seg=14)
    # The kitchen garden, fenced.
    for i in range(4):
        k.box(soil, 11.6 + i * 1.3, 12.5 + i * 1.3, 2.6, 5.6, -0.1, 0.18)
        for j in range(7):
            k.ball(
                rnd.choice([leaf, leaf2]),
                (12.05 + i * 1.3, 2.9 + j * 0.42, 0.32),
                0.18 + rnd.random() * 0.07,
                8,
            )
    k.rail(enamel, [(11.2, 2.2, 0), (17.0, 2.2, 0)], 0.8, 0.5, 0.025)
    k.person(12.0, 1.7, 0.0, cloth_b, navy, skin_a, hair_a, 0.4, arm=1)
    k.person(-7.4, 2.6, 0.0, coat, dark, skin_b, hair_b, -0.4)
    # Pylons that walk away across the plain.
    for i, (px, py) in enumerate(((-32, 14), (-42, 44), (-58, 92), (-80, 160))):
        g = height(px, py)
        for s in (-1, 1):
            k.cyl(steel, (px + s * 1.1, py, g - 0.3), (px + s * 0.25, py, g + 9.5), 0.09, seg=6)
        for z, w in ((9.4, 2.4), (7.9, 3.0)):
            k.cyl(steel, (px - w, py, g + z), (px + w, py, g + z), 0.08, seg=6)
        for j in range(4):
            z = j * 2.2
            k.cyl(
                steel,
                (px - 1.1 + j * 0.2, py, g + z),
                (px + 0.9 - j * 0.2, py, g + z + 2.2),
                0.05,
                seg=6,
            )
        k.ball(red_lamp, (px, py, g + 9.8), 0.2, 8)
    # A truck comes in on the road.
    truck(k, -33.5, 4.2, -7.42, enamel, lit=lamp("topside", "#fff0c8", 50))
    for _ in range(420):
        x, y = rnd.uniform(-70, 74), rnd.uniform(0.6, 85) ** 1.02
        z = height(x, y)
        on_top = z > -1
        if on_top and (y < 13 and -17 < x < 22):
            continue
        if -7 < z < -1 or (SILO[0] - 5 < x < SILO[1] + 5 and y < 7):
            continue
        if y > 2.8 and y < 7.4 and x < -24:
            continue
        s = rnd.uniform(0.18, 0.5)
        for _ in range(3):
            k.ball(
                scrub,
                (x + rnd.uniform(-s, s), y + rnd.uniform(-s, s), z + s * 0.3),
                s * rnd.uniform(0.6, 1),
                7,
                0.75,
            )
    for _ in range(150):
        a = rnd.choice([-1, 1])
        x, y = 1.2 + a * rnd.uniform(23, 33), rnd.uniform(0.4, 30)
        s = rnd.uniform(0.15, 0.7)
        k.ball(rock_hill, (x, y, height(x, y) + s * 0.2), s, 6, 0.8)
    k.build()
    road = Kit("road", bevel=0)
    vs, fs = [], []
    x = -200.0
    while x <= -21:
        c = 5.1
        for w in (-1.6, 1.6):
            y = c + w
            vs.append((x, y, height(x, y) + 0.06))
        x += 1.0
    for i in range(len(vs) // 2 - 1):
        fs.append((i * 2, i * 2 + 2, i * 2 + 3, i * 2 + 1))
    road._add(asphalt, vs, fs)
    road.build()


def standby():
    """The small lamps that never go out, so a dark room is still a room."""
    k = Kit("standby")
    em = lamp("standby", "#ff9a4a", 34)
    for name, (x0, x1, z0, z1) in ROOMS.items():
        y = 10.9 if name == "chamber" else 8.42
        xs = (x0 + 0.5, x1 - 0.5) if name != "chamber" else (x0 + 1.6, x1 - 1.6)
        z = z1 - 1.2 if name != "chamber" else z0 + 5.4
        for x in xs:
            k.box(dark, x - 0.16, x + 0.16, y - 0.1, y, z - 0.08, z + 0.2)
            k.box(em, x - 0.11, x + 0.11, y - 0.14, y - 0.08, z - 0.04, z + 0.15)
    for i in range(-14, 15):
        x = (i + 0.5) * BAY
        k.box(em, x - 0.08, x + 0.08, 5.42, 5.5, TUNNEL[2] + 3.3, TUNNEL[2] + 3.5)
    k.build()


def tram():
    """The tram on its own, for a sprite. It hangs from the beam."""
    k = Kit("tram")
    z0, z1 = TUNNEL[2], TUNNEL[3]
    y0, y1 = 0.75, 2.75
    a, b = -3.9, 3.9
    f, t = z0 + 0.7, z0 + 3.05
    k.box(enamel, a, b, y0, y1, f, f + 0.75)
    k.box(orange, a - 0.01, b + 0.01, y0 - 0.012, y1 + 0.012, f + 0.42, f + 0.6)
    k.box(dark, a + 0.2, b - 0.2, y0 + 0.15, y1 - 0.15, f - 0.18, f)
    k.box(enamel, a, b, y0, y1, t - 0.24, t)
    k.box(grey, a + 0.6, b - 0.6, y0 + 0.4, y1 - 0.4, t, t + 0.16)
    n = 7
    for i in range(n + 1):
        x = a + (b - a) * i / n
        for y in (y0, y1 - 0.1):
            k.box(
                enamel, x - 0.07 if i else x, x + 0.07 if i < n else x, y, y + 0.1, f + 0.7, t - 0.2
            )
    k.box(pane, a + 0.05, b - 0.05, y0 + 0.03, y0 + 0.05, f + 0.75, t - 0.24)
    k.box(floor_green, a + 0.05, b - 0.05, y0 + 0.05, y1 - 0.05, f + 0.7, f + 0.76)
    k.box(seafoam, a + 0.05, b - 0.05, y1 - 0.09, y1 - 0.04, f + 0.7, f + 1.25)
    for i in range(6):
        x = a + 0.75 + i * 1.25
        k.box(
            cloth_a if i % 2 else cloth_b, x - 0.3, x + 0.3, y1 - 0.6, y1 - 0.15, f + 0.95, f + 1.05
        )
        k.box(
            cloth_a if i % 2 else cloth_b, x - 0.3, x + 0.3, y1 - 0.2, y1 - 0.12, f + 1.05, f + 1.5
        )
    k.box(lamp("tram", "#fff0c4", 22), a + 0.4, b - 0.4, 1.6, 1.9, t - 0.3, t - 0.25)
    for s in (-2.4, 2.4):
        k.box(dark, s - 0.35, s + 0.35, 1.5, 2.0, t + 0.1, z1 - 0.35)
        for q in (-0.2, 0.2):
            k.cyl(steel, (s + q, 1.35, z1 - 0.3), (s + q, 2.15, z1 - 0.3), 0.14, seg=16)
    for y in (y0 + 0.35, y1 - 0.35):
        k.cyl(lamp("tram", "#fff6dd", 60), (b, y, f + 0.3), (b + 0.05, y, f + 0.3), 0.11, seg=14)
        k.cyl(lamp("tram", "#ff4a2a", 14), (a - 0.05, y, f + 0.3), (a, y, f + 0.3), 0.08, seg=14)
    k.person(a + 1.6, 2.1, f + 0.76, coat, navy, skin_a, hair_a, 0.5, h=1.5)
    k.person(b - 2.2, 1.9, f + 0.76, cloth_c, dark, skin_b, hair_b, -0.6, h=1.45)
    return k.build()


terrain()
cut_face()
control()
chamber()
biodome()
machines()
coolant()
motorpool()
bunks()
archive()
tunnel()
shaft()
silo()
topside()
standby()
TRAM = tram()

# --------------------------------------------------------------------- camera

W, H = FRAME["x1"] - FRAME["x0"], FRAME["z1"] - FRAME["z0"]
cam = bpy.data.cameras.new("cam")
cam.sensor_fit = "HORIZONTAL"
cam.sensor_width = 36
cam.lens = 36 * CAM["d"] / W
cam.shift_x = ((FRAME["x0"] + FRAME["x1"]) / 2 - CAM["x"]) / W
cam.shift_y = ((FRAME["z0"] + FRAME["z1"]) / 2 - CAM["eye"]) / W
cam.clip_end = 2000
co = bpy.data.objects.new("cam", cam)
co.location = (CAM["x"], -CAM["d"], CAM["eye"])
co.rotation_euler = (math.pi / 2, 0, 0)
scene.collection.objects.link(co)
scene.camera = co

# --------------------------------------------------------------------- lights

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
wn = world.node_tree
bg = wn.nodes["Background"]
tc = wn.nodes.new("ShaderNodeTexCoord")
sp = wn.nodes.new("ShaderNodeSeparateXYZ")
wr = wn.nodes.new("ShaderNodeValToRGB")
mp = wn.nodes.new("ShaderNodeMapRange")
mp.inputs["From Min"].default_value = -1
wn.links.new(tc.outputs["Generated"], sp.inputs[0])
wn.links.new(sp.outputs["Z"], mp.inputs["Value"])
wn.links.new(mp.outputs[0], wr.inputs[0])
wn.links.new(wr.outputs[0], bg.inputs["Color"])
els = wr.color_ramp.elements
els[0].position, els[1].position = 0.4, 0.95
mid = els.new(0.52)


def sky(low, horizon, high, strength):
    els[0].color, els[1].color, els[2].color = srgb(low), srgb(horizon), srgb(high)
    bg.inputs["Strength"].default_value = strength


def sun(name, direction, color, power, size):
    li = bpy.data.lights.new(name, "SUN")
    li.color = srgb(color)[:3]
    li.energy = power
    li.angle = math.radians(size)
    ob = bpy.data.objects.new(name, li)
    ob.rotation_euler = Vector(direction).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    ob.hide_render = True
    return ob


# Morning light comes low from the left, evening light low from the right.
SUNS = {
    "am": sun("am", (0.95, 0.72, -0.62), "#ffdcb0", 5.2, 0.8),
    "pm": sun("pm", (-0.95, 0.72, -0.62), "#ffc48c", 5.2, 0.8),
    "moon": sun("moon", (-0.5, 0.45, -0.9), "#b9d0ff", 1.0, 2.5),
}

# --------------------------------------------------------------------- render

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
cy = scene.cycles
cy.device = "GPU"
cy.samples = args.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.01
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.denoising_use_gpu = True
cy.max_bounces = 10
cy.diffuse_bounces = 5
cy.transparent_max_bounces = 24
cy.sample_clamp_indirect = 8
cy.film_transparent = True
scene.render.film_transparent = True
scene.render.use_persistent_data = True
scene.render.resolution_x = round(W * args.ppu)
scene.render.resolution_y = round(H * args.ppu)
scene.render.image_settings.file_format = "OPEN_EXR"
scene.render.image_settings.color_depth = "16"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Raw"

os.makedirs(args.out, exist_ok=True)

GROUPS = [*ROOMS, "tunnel", "silo", "topside", "standby", "beam"]
ALL = ["day", "am", "pm", "night", *GROUPS, "tram-day", "tram-lit", "tram-glow"]
want = ALL if args.layers == "all" else args.layers.split(",")


def crop(r):
    if not r:
        scene.render.use_border = False
        return
    x0, x1, z0, z1 = r
    scene.render.use_border = True
    scene.render.use_crop_to_border = True
    scene.render.border_min_x = max(0, (x0 - FRAME["x0"]) / W)
    scene.render.border_max_x = min(1, (x1 - FRAME["x0"]) / W)
    scene.render.border_min_y = max(0, (z0 - FRAME["z0"]) / H)
    scene.render.border_max_y = min(1, (z1 - FRAME["z0"]) / H)


meta = {
    "frame": FRAME,
    "rooms": ROOMS,
    "tunnel": TUNNEL,
    "silo": SILO,
    "shaft": SHAFT,
    "bay": BAY,
    "layers": {},
}
look = [float(v) for v in args.crop.split(",")] if args.crop else None
SPILL = 2.4

for name in want:
    for _, sock, _ in EMITTERS:
        sock.default_value = 0
    for s in SUNS.values():
        s.hide_render = True
    sky("#000000", "#000000", "#000000", 0)
    region = None
    show_tram = name.startswith("tram")
    for ob in scene.collection.objects:
        ob.is_holdout = False
        if ob.type in ("MESH", "CURVE"):
            ob.visible_camera = True
    if name in ("day", "tram-day"):
        sky("#c9bfae", "#e6e2d4", "#8fbbd6", 1.0)
    elif name in ("am", "pm"):
        SUNS[name].hide_render = False
    elif name == "night":
        sky("#2a3038", "#6d7480", "#2c4260", 1.0)
        SUNS["moon"].hide_render = False
    else:
        g = "tram" if show_tram else name
        for group, sock, power in EMITTERS:
            if group == g:
                sock.default_value = power
        if name in ROOMS:
            x0, x1, z0, z1 = ROOMS[name]
            region = (x0 - SPILL, x1 + SPILL, z0 - SPILL, z1 + SPILL)
        elif name == "beam":
            x0, x1, z0, z1 = ROOMS["chamber"]
            region = (x0 - SPILL, x1 + SPILL, z0 - SPILL, z1 + SPILL)
        elif name == "silo":
            region = (SILO[0] - 5, SILO[1] + 5, SILO[2] - 2, SILO[3] + 5)
        elif name == "tunnel":
            region = (FRAME["x0"], FRAME["x1"], TUNNEL[2] - 3, TUNNEL[3] + 3)
        elif name == "topside":
            region = (FRAME["x0"], FRAME["x1"], -9, FRAME["z1"])
    if show_tram:
        region = (-12, 12, TUNNEL[2] - 1.5, TUNNEL[3] + 1.5)
    for ob in TRAM:
        ob.hide_render = not show_tram
    if name in ("tram-day", "tram-lit"):
        for ob in scene.collection.objects:
            if ob.type in ("MESH", "CURVE") and ob not in TRAM:
                ob.visible_camera = False
    if name == "tram-glow":
        for ob in TRAM:
            ob.visible_camera = False
    if look and not show_tram:
        region = look
    crop(region)
    f = os.path.join(args.out, f"{name}.exr")
    scene.render.filepath = f
    bpy.ops.render.render(write_still=True)
    meta["layers"][name] = region or (FRAME["x0"], FRAME["x1"], FRAME["z0"], FRAME["z1"])
    print("LAYER", name, flush=True)

with open(os.path.join(args.out, "layout.json"), "w") as fh:
    json.dump(meta, fh, indent=1)
