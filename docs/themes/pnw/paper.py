"""Makes the paper, the uneven ink, the ragged and dry-brush edges, the sun and the row of trees.

All of it comes from numbers and fixed seeds. Every tile repeats without a seam. The
pictures beside them are made another way, and PROMPTS.md says how.

    python paper.py        needs numpy and Pillow, and writes into app/src/themes/pnw/art
"""
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).parents[3] / "app/src/themes/pnw/art"


def noise(n, sx, sy, seed):
    """Smooth noise that wraps, `sx` by `sy` pixels coarse, scaled to about -1..1."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    kx, ky = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))
    out = np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi ** 2) * ((kx * sx) ** 2 + (ky * sy) ** 2))))
    return out / (out.std() * 2.2)

def fibers(n, count, seed, length=(20, 90), lean=None, width=.8):
    """Long mulberry fibers: curved hairs that wrap round the edges."""
    r = np.random.default_rng(seed)
    a = np.zeros((n, n), np.float32)
    for _ in range(count):
        x, y = r.uniform(0, n, 2)
        ang = r.uniform(0, np.pi) if lean is None else lean + r.normal(0, .28)
        L = r.uniform(*length); bend = r.normal(0, .018); strength = r.uniform(.35, 1)
        for s in np.arange(0, L, .5):
            ang += bend * .5 + r.normal(0, .012)
            x += np.cos(ang) * .5; y += np.sin(ang) * .5
            fade = np.sin(np.pi * s / L) ** .5
            ix, iy = int(np.floor(x)), int(np.floor(y)); fx, fy = x - ix, y - iy
            for dx, dy, w in ((0, 0, (1-fx)*(1-fy)), (1, 0, fx*(1-fy)), (0, 1, (1-fx)*fy), (1, 1, fx*fy)):
                a[(iy+dy) % n, (ix+dx) % n] = max(a[(iy+dy) % n, (ix+dx) % n], w * strength * fade * width)
    return a

def paper(kind, n=512, seed=1):
    """How much lighter or darker the paper is at each point, about -1 to 1."""
    fine = noise(n, .7, .7, seed)
    cloud = noise(n, 40, 40, seed + 1) * .12
    if kind == "kraft":      # Rainier. Straight grain down the sheet, as on a cedar block.
        grain = noise(n, .55, 34, seed + 2) * .62 + noise(n, 1.6, 90, seed + 3) * .42
        hair = fibers(n, 70, seed + 4, (30, 130), np.pi / 2) - fibers(n, 60, seed + 5, (20, 80), np.pi / 2)
    elif kind == "linen":    # Orcas Island. A fine weave both ways, with loose fibers.
        grain = noise(n, .5, 12, seed + 2) * .42 + noise(n, 12, .5, seed + 3) * .42
        hair = fibers(n, 120, seed + 4) - fibers(n, 70, seed + 5)
    else:                    # Bainbridge. Laid paper: lines across, and long fibers.
        laid = np.sin(np.arange(n) / n * 2 * np.pi * (n // 8))[:, None] * .16
        grain = noise(n, 40, .6, seed + 2) * .55 + laid
        hair = fibers(n, 100, seed + 4, (30, 110), .1) - fibers(n, 60, seed + 5, (20, 90))
    v = fine * .40 + cloud + grain * .8 + hair * 1.05
    # Even out the big patches, so the eye can't find where the tile repeats.
    f = np.fft.fft2(v); k = np.hypot(*np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n)))
    v = np.real(np.fft.ifft2(f * (1 - .85 * np.exp(-(k * n / 7) ** 2))))
    return np.clip(v, -1.6, 1.6) / 1.6

def out(name, im, **kw): im.save(HERE / f"{name}.webp", method=6, **kw); print(name, im.size, (HERE / f"{name}.webp").stat().st_size, "bytes")
def alpha(a): z = np.zeros(a.shape + (4,), np.uint8); z[..., 3] = np.clip(a * 255, 0, 255).round(); return Image.fromarray(z, "RGBA")
def n1(n, s, seed):
    f = np.fft.fft(np.random.default_rng(seed).standard_normal(n)); v = np.real(np.fft.ifft(f * np.exp(-2 * (np.pi * np.fft.fftfreq(n) * s) ** 2))); return v / v.std()
def step(a, b, v): t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def tile(name, kind, seed, n=384, levels=6, dark=.34, light=.5):
    v = paper(kind, n, seed); q = np.round(np.clip(v * 1.15, -1, 1) * levels) / levels
    a = np.where(q > 0, q * light, -q * dark); rgb = np.where(q[..., None] > 0, np.array([255, 247, 228]), np.array([46, 34, 20]))
    im = np.dstack([np.where(a[..., None] == 0, 0, rgb), a * 255]).astype(np.uint8); out(name, Image.fromarray(im, "RGBA"), lossless=True, quality=100)

def uneven(name, seed, sx, sy, much, n=256):
    """Ink that took more in some places: soft brown patches, never lighter than the color itself."""
    v = noise(n, sx, sy, seed) * .7 + noise(n, sx * .3, sy * .3, seed + 1) * .3
    v = np.asarray(Image.fromarray((np.clip(v * .5 + .5, 0, 1) * 255).astype(np.uint8)).resize((128, 128), Image.LANCZOS)) / 255.
    v = (v - v.min()) / (v.max() - v.min())
    im = np.zeros((128, 128, 4), np.uint8); im[..., :3] = (58, 36, 14); im[..., 3] = np.round(v * much * 255)
    out(name, Image.fromarray(im, "RGBA"), quality=40, alpha_quality=95, exact=True)

def fade(name, seed, w=640, h=96, along=(9, .6)):
    """Where a picture runs out into the paper: a soft gradation, broken up by the grain. Opaque at the bottom."""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((h * 2, w))); ky, kx = np.meshgrid(np.fft.fftfreq(h * 2), np.fft.fftfreq(w), indexing="ij")
    g = np.real(np.fft.ifft2(f * np.exp(-2 * np.pi ** 2 * ((kx * along[0]) ** 2 + (ky * along[1]) ** 2))))[:h]; g /= g.std()
    s = np.real(np.fft.ifft2(np.fft.fft2(r.standard_normal((h * 2, w))) * np.exp(-2 * np.pi ** 2 * ((kx * .7) ** 2 + (ky * .7) ** 2))))[:h]; s /= s.std()
    y = np.linspace(0, 1, h)[:, None]; a = step(.0, 1, y + (g * .10 + s * .07) * np.sin(np.pi * np.clip(y, 0, 1)) ** .7); a[-3:] = 1; a[:2] = 0
    out(name, alpha(np.round(a * 24) / 24), quality=50, alpha_quality=80)

def edge(name, seed, w=640, h=30, rough=3.2, base=13, bristle=5):
    """The top edge of a printed block. Solid below, dry at the lip."""
    r = np.random.default_rng(seed); top = base + n1(w, 22, seed) * rough * .7 + n1(w, 3.5, seed + 1) * rough * .35 + n1(w, .8, seed + 2) * .7
    y = np.arange(h)[:, None] + .5; a = np.clip(y - top[None] + .5, 0, 1)
    s = noise(640, 5, .6, seed + 3)[:h, :w] * .6 + noise(640, .7, .7, seed + 4)[:h, :w] * .6; dry = np.clip(1 - (y - top[None]) / bristle, 0, 1); a = a * (1 - (s > .75 - dry * .7) * dry * .85)
    a[-4:] = 1; out(name, alpha(np.round(a * 12) / 12), lossless=True, quality=100)

def sun(name, seed, n=300):
    """A disc cut by hand and printed on dry paper: a wavering rim, specks, and less ink toward the bottom."""
    y, x = np.mgrid[0:n, 0:n] + .5; dx, dy = (x - n / 2) / (n / 2), (y - n / 2) / (n / 2); ang = ((np.arctan2(dy, dx) / (2 * np.pi)) % 1 * 720).astype(int) % 720
    rim = .955 + n1(720, 40, seed) * .006 + n1(720, 6, seed + 1) * .004 + n1(720, 1.2, seed + 2) * .003; d = np.hypot(dx, dy); a = np.clip((rim[ang] - d) * n / 2 + .5, 0, 1)
    g = noise(n, .8, .8, seed + 3) * .7 + noise(n, 1, 9, seed + 4) * .45 + noise(n, 14, 14, seed + 5) * .5
    ink = 1 - np.clip(g - .52 + dy * .10, 0, 1) * .9; ink *= .97 - .13 * step(.1, 1, dy); out(name, alpha(np.round(a * ink * 20) / 20), lossless=False, quality=50, alpha_quality=90)

def ragged(name, seed, corner, much, n=360, slice=72):
    """A cut piece of paper as a nine-part mask at three times its size: ragged sides, a clear rim.

    The sides repeat every `n - 2 * slice` pixels, so a mask with `round` shows no seam."""
    run = n - 2 * slice; line = lambda k: (n1(run, 26, seed + k) * .5 + n1(run, 6, seed + k + 9) * .45 + n1(run, 1.6, seed + k + 18) * .3) * much
    at = lambda k, t: 5 * 1.2 + line(k)[(t - slice).astype(int) % run]
    y, x = np.mgrid[0:n, 0:n] + .5; inside = np.minimum.reduce([x - at(0, y), n - at(1, y) - x, y - at(2, x), n - at(3, x) - y])
    cx, cy = np.abs(x - n / 2) - (n / 2 - corner - 5), np.abs(y - n / 2) - (n / 2 - corner - 5); wob = at(0, y + x) * .6 - 3.6
    arc = corner - np.hypot(np.maximum(cx, 0), np.maximum(cy, 0)) - wob; inside = np.where((cx > 0) & (cy > 0), np.minimum(inside + 2, arc), inside)
    out(name, alpha(np.round(np.clip(inside + .5, 0, 1) * 12) / 12), lossless=True, quality=100)

def rings(name, seed, n=480, slice=108):
    """Three depth lines around a card, each with a wander of its own, as a nine-part mask at three times its size."""
    run = n - 2 * slice; y, x = np.mgrid[0:n, 0:n] + .5; a = np.zeros((n, n))
    for k, (at, corner, ink) in enumerate(((5, 88, .5), (17, 76, .75), (29, 64, 1))):
        line = lambda j: (n1(run, 26, seed + 7 * k + j) * .55 + n1(run, 7, seed + 7 * k + j + 40) * .4) * 1.7
        off = lambda j, t: at + line(j)[(t - slice).astype(int) % run]
        d = np.minimum.reduce([x - off(0, y), n - off(1, y) - x, y - off(2, x), n - off(3, x) - y])
        cx, cy = np.abs(x - n / 2) - (n / 2 - corner - at), np.abs(y - n / 2) - (n / 2 - corner - at)
        d = np.where((cx > 0) & (cy > 0), corner - np.hypot(np.maximum(cx, 0), np.maximum(cy, 0)), d)
        a = np.maximum(a, np.clip(2.1 - np.abs(d), 0, 1) * ink)
    out(name, alpha(np.round(a * 12) / 12), lossless=True, quality=100)

def trees(name):
    """The low part of the forest as a strip that repeats, shape only. It becomes the top of the bar."""
    im = Image.open(HERE / "r-firs.webp"); a = np.asarray(im)[..., 3] / 255.; w = a.shape[1]; a = a[:, int(w * .0):int(w * .70)]; h = a.shape[0]; a = a[int(h * .52):int(h * .985)]
    a = np.concatenate([a, a[:, ::-1]], 1); im = Image.fromarray((a * 255).astype(np.uint8)).resize((1100, round(a.shape[0] * 1100 / a.shape[1])), Image.LANCZOS); a = np.asarray(im) / 255.
    out(name, alpha(np.round(a * 8) / 8), lossless=True, quality=100)

if __name__ == "__main__":
    tile("r-paper", "kraft", 3); tile("o-paper", "linen", 5); tile("b-paper", "laid", 9)
    uneven("r-ink", 4, 5, 34, .17); uneven("o-ink", 6, 20, 16, .12); uneven("b-ink", 8, 40, 5, .15)
    edge("r-edge", 21); edge("o-edge", 23, rough=3.8, bristle=8); edge("b-edge", 25, rough=1.6, bristle=6)
    ragged("r-cut", 41, 9, 2.6); ragged("o-cut", 43, 64, 2.2); ragged("b-cut", 45, 9, 1.7); rings("o-rings", 47)
    fade("fade", 12); sun("sun", 31); trees("r-trees")
