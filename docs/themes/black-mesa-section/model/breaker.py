"""The done control: a moulded breaker, thrown from left to right.

Renders a strip of frames for each handle, by day and by night. The lens on
the left shows only once the handle has gone over, and then it is lit.
"""

import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import EMITTERS, Kit, lamp, mat, srgb  # noqa: E402

out = sys.argv[1]
SCALE = float(sys.argv[2]) if len(sys.argv) > 2 else 3
FRAMES = 9
W, H = 72, 48  # CSS pixels

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
body = mat("bakelite", "#23211f", 0.32, wear=0.05, scale=0.3, coat=0.35)
well = mat("well", "#0f0f10", 0.6)
ivory = mat("ivory", "#ece3cc", 0.3, wear=0.04, scale=0.3, coat=0.4)
hot = mat("hot", "#e4561a", 0.3, wear=0.04, scale=0.3, coat=0.4)
brass = mat("brass", "#b7a07a", 0.3, metal=1)
lens = lamp("on", "#ffae3a", 7)
lens.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = srgb("#4a2f12")

# One unit is ten CSS pixels. x right, y up the screen, z towards the viewer.
k = Kit("body", bevel=0.0)
k.build()


def rounded(name, m, w, h, r, z0, z1, bevel=0.12, hole=None):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"
    cu.fill_mode = "BOTH"
    cu.extrude = (z1 - z0) / 2 - bevel
    cu.bevel_depth = bevel
    cu.bevel_resolution = 4

    def loop(w, h, r):
        s = cu.splines.new("POLY")
        pts = []
        for cx, cy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for i in range(9):
                q = math.radians(a + i * 90 / 8)
                pts.append((cx * (w / 2 - r) + math.cos(q) * r, cy * (h / 2 - r) + math.sin(q) * r))
        s.points.add(len(pts) - 1)
        for i, (x, y) in enumerate(pts):
            s.points[i].co = (x, y, 0, 1)
        s.use_cyclic_u = True

    loop(w - 2 * bevel, h - 2 * bevel, max(0.05, r - bevel))
    if hole:
        loop(hole[0] + 2 * bevel, hole[1] + 2 * bevel, hole[2])
    cu.materials.append(m)
    ob = bpy.data.objects.new(name, cu)
    ob.location.z = (z0 + z1) / 2
    scene.collection.objects.link(ob)
    return ob


rounded("case", body, 6.4, 4.0, 0.75, 0, 1.1, 0.16, hole=(4.9, 2.3, 0.35))
rounded("floor", well, 5.6, 3.0, 0.3, -0.2, 0.12, 0.05)
rounded("lens", lens, 1.5, 1.7, 0.28, 0.1, 0.5, 0.12).location.x = -1.5
s = Kit("screws", bevel=0)
for x in (-2.82, 2.82):
    s.cyl(brass, (x, 0, 1.05), (x, 0, 1.13), 0.17, seg=20)
    s.box(well, x - 0.13, x + 0.13, -0.025, 0.025, 1.1, 1.14)
s.build()


def handle(name, m):
    """A paddle on a pivot under the face, with three ribs for a thumb."""
    h = Kit(name, bevel=0.1)
    prof = [(-1.02, 0.0), (1.02, 0.0), (0.8, 1.55), (0.62, 1.75), (-0.62, 1.75), (-0.8, 1.55)]
    w = 0.98
    vs = [(x, y, z) for y in (-w, w) for x, z in prof]
    n = len(prof)
    fs = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    fs += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    h._add(m, vs, fs)
    for x in (-0.32, 0, 0.32):
        h.box(m, x - 0.07, x + 0.07, -0.7, 0.7, 1.7, 1.86)
    obs = h.build()
    piv = bpy.data.objects.new(name, None)
    scene.collection.objects.link(piv)
    piv.location.z = -0.35
    for o in obs:
        o.parent = piv
        o.location.z = 0.15
    return piv, obs


HANDLES = {"plain": handle("plain", ivory), "first": handle("first", hot)}

cam = bpy.data.cameras.new("cam")
cam.type = "PERSP"
cam.sensor_width = 36
D = 34
cam.lens = 36 * D / (W / 10)
co = bpy.data.objects.new("cam", cam)
co.location = (0, 0, D)
scene.collection.objects.link(co)
scene.camera = co

world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
key = bpy.data.lights.new("key", "AREA")
key.size = 5
ko = bpy.data.objects.new("key", key)
ko.location = (-6, 9, 11)
ko.rotation_euler = (math.radians(-38), math.radians(-28), 0)
scene.collection.objects.link(ko)

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
cy = scene.cycles
cy.device = "GPU"
cy.samples = 160
cy.use_denoising = True
cy.denoising_use_gpu = True
scene.render.film_transparent = True
scene.render.resolution_x = round(W * SCALE)
scene.render.resolution_y = round(H * SCALE)
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"

for mode in ("light", "dark"):
    if mode == "light":
        bg.inputs[0].default_value, bg.inputs[1].default_value = srgb("#dfe6e4"), 0.9
        key.energy, key.color = 1500, srgb("#fff0dc")[:3]
        scene.view_settings.exposure = 0.35
    else:
        bg.inputs[0].default_value, bg.inputs[1].default_value = srgb("#a3b2c0"), 1.5
        key.energy, key.color = 2100, srgb("#e4e6ea")[:3]
        scene.view_settings.exposure = 0.3
    for name, (piv, obs) in HANDLES.items():
        for other, (_, o2) in HANDLES.items():
            for o in o2:
                o.hide_render = other != name
        for f in range(FRAMES):
            t = f / (FRAMES - 1)
            # A breaker resists, then snaps over.
            e = t * t * (3 - 2 * t)
            piv.rotation_euler.y = math.radians(-40 + 80 * e)
            piv.location.x = -0.35 + 0.7 * e
            for _, sock, power in EMITTERS:
                sock.default_value = power if t > 0.8 else 0
            scene.render.filepath = os.path.join(out, f"{mode}-{name}-{f}.png")
            bpy.ops.render.render(write_still=True)
