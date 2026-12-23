"""Lights the level, then writes everything the page needs.

A 1998 level stored a tiny picture of the light on every wall, about one sample
each half metre, and a separate one for every light that could switch. This
does the same. Blender's renderer works out the light. The page adds it up.

usage: bake.py <out dir> [samples]
"""

import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import level  # noqa: E402
import textures as T  # noqa: E402

out = sys.argv[1]
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 256
os.makedirs(out, exist_ok=True)
WIDTH = 256
LAYERS = ("day", "am", "pm", "night", "standby", "own", "extra")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
chunks = level.build()

# --------------------------------------------------------------- pack the light


def pack(chunk, y0):
    """Shelves of small rectangles. Faces that share a patch share one."""
    want, shared = [], {}
    for i, (_, _, _, _, size) in enumerate(chunk.faces):
        if isinstance(size[0], str):
            shared.setdefault(size, []).append(i)
        else:
            want.append((size[1], size[0], [i]))
    want += [(k[2], k[1], v) for k, v in shared.items()]
    want.sort(key=lambda q: (-q[0], -q[1]))
    spots = {}
    x, y, row = 0, y0, 0
    for h, w, ids in want:
        if x + w > WIDTH:
            x, y, row = 0, y + row, 0
        for i in ids:
            spots[i] = (x, y, w, h)
        x += w
        row = max(row, h)
    return spots, y + row


top = 0
for c in chunks:
    c.y0 = top
    c.spots, top = pack(c, top)
    c.y1 = top
HEIGHT = top
print("light", WIDTH, HEIGHT, "faces", sum(len(c.faces) for c in chunks), flush=True)

# -------------------------------------------------------------------- materials

MEAN = [t.c[t.a != T.CUT].mean(0) if (t.a != T.CUT).any() else t.c.mean((0, 1)) for t in T.OUT]
POWER = {
    "l-tube": 15,
    "l-warm": 12,
    "l-cool": 18,
    "l-red": 10,
    "l-standby": 1.5,
    "l-water": 10,
    "window-lit": 5,
}
pics = {}


def picture(name, rgba):
    h, w = rgba.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    im.colorspace_settings.name = "sRGB"
    im.pixels.foreach_set((rgba[::-1].astype(np.float32) / 255).ravel())
    im.pack()
    return im


rock = T.rock()
for i, t in enumerate(T.OUT):
    a = np.where(t.a == T.CUT, 0, 255)[..., None]
    pics[i] = picture(t.name, np.concatenate([np.clip(t.c, 0, 255), a], -1))
pics[level.ROCK] = picture("rock", np.concatenate([rock, np.full((*rock.shape[:2], 1), 255)], -1))
target = bpy.data.images.new("light", WIDTH, HEIGHT, float_buffer=True)
EMIT = []
MATS = {}


def material(tex, group):
    glows = tex >= 0 and (T.OUT[tex].a == T.BRIGHT).any()
    key = (tex, group if glows else None)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(f"{tex}-{group}")
    m.use_nodes = True
    nt = m.node_tree
    n, L = nt.nodes, nt.links.new
    n.clear()
    o = n.new("ShaderNodeOutputMaterial")
    d = n.new("ShaderNodeBsdfDiffuse")
    im = n.new("ShaderNodeTexImage")
    im.image = pics[tex]
    im.interpolation = "Closest"
    uv = n.new("ShaderNodeUVMap")
    uv.uv_map = "tex"
    L(uv.outputs[0], im.inputs[0])
    L(im.outputs[0], d.inputs[0])
    sh = d.outputs[0]
    if glows:
        mask = np.zeros((*T.OUT[tex].a.shape, 4), np.float32)
        mask[..., :3] = np.where(T.OUT[tex].a == T.BRIGHT, 255, 0)[..., None]
        mask[..., 3] = 255
        im2 = n.new("ShaderNodeTexImage")
        im2.image = picture(f"mask{tex}", mask)
        im2.interpolation = "Closest"
        L(uv.outputs[0], im2.inputs[0])
        e = n.new("ShaderNodeEmission")
        L(im.outputs[0], e.inputs[0])
        k = n.new("ShaderNodeMath")
        k.operation = "MULTIPLY"
        L(im2.outputs[0], k.inputs[0])
        k.inputs[1].default_value = 0
        L(k.outputs[0], e.inputs[1])
        EMIT.append((group, k.inputs[1], POWER.get(T.OUT[tex].name, 1.6)))
        add = n.new("ShaderNodeAddShader")
        L(sh, add.inputs[0])
        L(e.outputs[0], add.inputs[1])
        sh = add.outputs[0]
    if tex >= 0 and (T.OUT[tex].a == T.CUT).any():
        # Light passes through the holes, but the face itself is still lit.
        lp = n.new("ShaderNodeLightPath")
        a = n.new("ShaderNodeMath")
        a.operation = "ADD"
        L(lp.outputs["Is Shadow Ray"], a.inputs[0])
        L(lp.outputs["Is Diffuse Ray"], a.inputs[1])
        inv = n.new("ShaderNodeMath")
        inv.operation = "SUBTRACT"
        inv.inputs[0].default_value = 1
        L(im.outputs[1], inv.inputs[1])
        mul = n.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.use_clamp = True
        L(a.outputs[0], mul.inputs[0])
        L(inv.outputs[0], mul.inputs[1])
        tr = n.new("ShaderNodeBsdfTransparent")
        mx = n.new("ShaderNodeMixShader")
        L(mul.outputs[0], mx.inputs[0])
        L(sh, mx.inputs[1])
        L(tr.outputs[0], mx.inputs[2])
        sh = mx.outputs[0]
    L(sh, o.inputs[0])
    bt = n.new("ShaderNodeTexImage")
    bt.image = target
    bt.select = True
    n.active = bt
    MATS[key] = m
    return m


# ------------------------------------------------------------------------ mesh


def light_uv(chunk, i, lm, size, bake):
    x, y, w, h = chunk.spots[i]
    if isinstance(size[0], str):
        return [(x + 0.5 + a * (w - 1), y + 0.5 + b * (h - 1)) for a, b in lm]
    if bake:
        return [(x + a * w, y + b * h) for a, b in lm]
    return [(x + 0.5 + a * (w - 1), y + 0.5 + b * (h - 1)) for a, b in lm]


def mesh(name, parts):
    verts, faces, uv1, uv2, slot, slots = [], [], [], [], [], {}
    me = bpy.data.meshes.new(name)
    for c in parts:
        for i, (tex, pts, uvs, lm, size) in enumerate(c.faces):
            o = len(verts)
            verts += [tuple(p) for p in pts]
            faces.append(tuple(range(o, o + len(pts))))
            uv1 += [(u, 1 - v) for u, v in uvs]
            uv2 += [(a / WIDTH, b / HEIGHT) for a, b in light_uv(c, i, lm, size, True)]
            m = material(tex, c.group)
            if m.name not in slots:
                slots[m.name] = len(slots)
                me.materials.append(m)
            slot.append(slots[m.name])
    me.from_pydata(verts, [], faces)
    a = me.uv_layers.new(name="tex")
    a.data.foreach_set("uv", np.array(uv1, np.float32).ravel())
    b = me.uv_layers.new(name="light")
    b.data.foreach_set("uv", np.array(uv2, np.float32).ravel())
    me.polygons.foreach_set("material_index", slot)
    me.uv_layers.active = b
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


solid = mesh("solid", [c for c in chunks if c.name not in ("tram", "water")])
tram = mesh("tram", [c for c in chunks if c.name == "tram"])
water = mesh("water", [c for c in chunks if c.name == "water"])

for group, kind, p, aim, colour, watts, size in level.LAMPS:
    li = bpy.data.lights.new("lamp", kind)
    li.color = [(v / 255) ** 2.2 for v in T.rgb(colour)]
    li.energy = watts
    li.shadow_soft_size = 0.12 if kind == "SPOT" else size
    if kind == "SPOT":
        li.spot_size = math.radians(size)
        li.spot_blend = 0.35
    ob = bpy.data.objects.new("lamp", li)
    ob.location = p
    if aim:
        ob.rotation_euler = (Vector(aim) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
    ob["group"] = group
    scene.collection.objects.link(ob)

SUNS = {}
for name, d, colour, power, size in (
    ("am", (0.95, 0.72, -0.62), "#ffdca8", 5.4, 0.6),
    ("pm", (-0.95, 0.72, -0.62), "#ffb878", 5.4, 0.6),
    ("night", (-0.5, 0.45, -0.9), "#b4c2da", 0.9, 1.5),
):
    li = bpy.data.lights.new(name, "SUN")
    li.color = [(v / 255) ** 2.2 for v in T.rgb(colour)]
    li.energy = power
    li.angle = math.radians(size)
    ob = bpy.data.objects.new(name, li)
    ob.rotation_euler = Vector(d).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(ob)
    SUNS[name] = ob
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]

# ------------------------------------------------------------------------ bake

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "OPTIX"
cy = scene.cycles
cy.device = "GPU"
cy.samples = SAMPLES
cy.max_bounces = 5
cy.diffuse_bounces = 4
cy.transparent_max_bounces = 16
cy.sample_clamp_indirect = 6
scene.render.bake.margin = 2
scene.render.bake.margin_type = "EXTEND"
scene.render.bake.use_pass_direct = True
scene.render.bake.use_pass_indirect = True
scene.render.bake.use_pass_color = False


def set_light(layer):
    groups = {
        "standby": {"standby"},
        "own": {c.group for c in chunks} - {"standby", None},
        "extra": {"beam", "tunnel"},
    }.get(layer, set())
    for g, sock, power in EMIT:
        sock.default_value = power if g in groups and layer != "standby" else 0
    for ob in scene.collection.objects:
        if ob.type == "LIGHT":
            ob.hide_render = ob.get("group") not in groups if "group" in ob else ob.name != layer
    bg.inputs[0].default_value = (
        *[
            (v / 255) ** 2.2
            for v in T.rgb({"day": "#b9cdd6", "night": "#68768a"}.get(layer, "#000000"))
        ],
        1,
    )
    bg.inputs[1].default_value = {"day": 0.85, "night": 0.42}.get(layer, 0)


def bake(ob):
    for o in scene.collection.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="DIFFUSE")
    a = np.empty(WIDTH * HEIGHT * 4, np.float32)
    target.pixels.foreach_get(a)
    return a.reshape(HEIGHT, WIDTH, 4)[..., :3].copy()


scales = {c.name: [] for c in chunks}
for layer in LAYERS:
    set_light(layer)
    full = np.zeros((HEIGHT, WIDTH, 3), np.float32)
    for ob, names in ((solid, None), (tram, "tram"), (water, "water")):
        for o in (tram, water):
            o.hide_render = o is not ob
        if names == "tram" and layer == "own":
            # The tram's own lamps only. The platform is in "extra".
            for o in scene.collection.objects:
                if o.type == "LIGHT" and o.get("group") == "tunnel":
                    o.hide_render = True
            for g, sock, _ in EMIT:
                if g == "tunnel":
                    sock.default_value = 0
        got = bake(ob)
        for c in chunks:
            if (c.name in ("tram", "water")) == bool(names) and (not names or c.name == names):
                full[c.y0 : c.y1] = got[c.y0 : c.y1]
    enc = np.zeros((HEIGHT, WIDTH, 3), np.uint8)
    for c in chunks:
        part = full[c.y0 : c.y1]
        lit = part[part.max(-1) > 1e-4]
        s = float(np.percentile(lit, 99.3)) if len(lit) else 0.0
        scales[c.name].append(round(s, 4))
        if s > 0:
            enc[c.y0 : c.y1] = np.power(np.clip(part / s, 0, 1), 1 / 2.2) * 255 + 0.5
    # Sixty-four steps of light, as those engines kept.
    enc = (np.round(enc / 255 * 63) * 255 / 63 + 0.5).astype(np.uint8)
    Image.fromarray(enc).save(
        os.path.join(out, f"light-{layer}.webp"), lossless=True, quality=100, method=6
    )
    print("LAYER", layer, flush=True)

# --------------------------------------------------------------------- pictures

skies = {m: T.sky(m) for m in ("am", "pm", "night")}
pal = T.palette([t.c for t in T.OUT] + [rock[::2, ::2]])
sheet = np.concatenate([np.asarray(T.index(t.c, pal)) for t in T.OUT], 0)
mask = np.concatenate([t.a for t in T.OUT], 0)
lossless = {"lossless": True, "quality": 100, "method": 6}
Image.fromarray(sheet).save(os.path.join(out, "textures.webp"), **lossless)
Image.fromarray(mask).convert("RGB").save(os.path.join(out, "masks.webp"), **lossless)
Image.fromarray(np.asarray(T.index(rock, T.palette([rock], 96)))).save(
    os.path.join(out, "rock.webp"), **lossless
)
for m, s in skies.items():
    Image.fromarray(np.asarray(T.index(s, T.palette([s], 64)))).save(
        os.path.join(out, f"sky-{m}.webp"), **lossless
    )
for m in ("light", "dark"):
    T.breaker(m).resize((180 * 2, 48 * 2), Image.NEAREST).save(
        os.path.join(out, f"breaker-{m}.png"), optimize=True
    )
T.grain().save(os.path.join(out, "grain.png"), optimize=True)

# ------------------------------------------------------------------------ mesh
# Sixteen bytes a corner: place (3 x int16), picture (2), light (2), which (2 x uint8).

corner = np.dtype([("p", "<i2", 3), ("t", "<i2", 2), ("l", "<u2", 2), ("i", "u1", 2)])
blob, info = b"", []
for c in chunks:
    v, idx = [], []
    for i, (tex, pts, uvs, lm, size) in enumerate(c.faces):
        o = len(v)
        du, dv = math.floor(min(u for u, _ in uvs)), math.floor(min(w for _, w in uvs))
        which = 255 if tex == level.ROCK else tex
        for p, (a, b), (s, t) in zip(pts, uvs, light_uv(c, i, lm, size, False)):
            v.append(
                (
                    tuple(round(q * 256) for q in p),
                    (round((a - du) * 1024), round((b - dv) * 1024)),
                    (round(s * 32), round(t * 32)),
                    (which, 0),
                )
            )
        idx += [k for j in range(1, len(pts) - 1) for k in (o, o + j, o + j + 1)]
    arr = np.array(v, dtype=corner)
    ind = np.array(idx, "<u2")
    assert len(v) < 65536, c.name
    vb, ib = arr.tobytes(), ind.tobytes()
    ib += b"\0" * (-len(ib) % 4)
    info.append(
        {
            "name": c.name,
            "group": c.group,
            "v": [len(blob), len(v)],
            "i": [len(blob) + len(vb), len(idx)],
            "scale": scales[c.name],
            "glow": [[*[round(q, 2) for q in s[:4]], s[4], s[5]] for s in c.sprites],
        }
    )
    blob += vb + ib
with open(os.path.join(out, "mesh.bin"), "wb") as fh:
    fh.write(blob)
with open(os.path.join(out, "scene.json"), "w") as fh:
    json.dump(
        {
            "rooms": level.ROOMS,
            "tunnel": level.TUNNEL,
            "silo": level.SILO,
            "shaft": level.SHAFT,
            "bay": level.BAY,
            "light": [WIDTH, HEIGHT],
            "layers": LAYERS,
            "count": len(T.OUT),
            "rock": [T.ROCK_SPAN_X, T.ROCK_SPAN_Z],
            "chunks": info,
        },
        fh,
        separators=(",", ":"),
    )
print("triangles", sum(c["i"][1] for c in info) // 3, "mesh", len(blob))
