"""Makes the paper, the uneven ink, the ragged edges, the sun and the row of trees.

All of it comes from numbers and fixed seeds. Every tile repeats without a seam. The
pictures beside them are made another way, and PROMPTS.md says how.

    python paper.py [folder]

It needs numpy and Pillow. It writes into app/src/themes/pnw/art, or into the folder.
"""

import sys
from pathlib import Path

import numpy as np
from numpy.typing import NDArray
from PIL import Image

ART = Path(__file__).parents[3] / "app/src/themes/pnw/art"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ART

Grid = NDArray[np.floating]


# ------------------------------------------------------------------ helpers


def noise(n: int, sx: float, sy: float, seed: int) -> Grid:
    """Smooth noise that wraps, `sx` by `sy` pixels coarse, scaled to about -1..1."""
    f = np.fft.fft2(np.random.default_rng(seed).standard_normal((n, n)))
    kx, ky = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))
    v = np.real(np.fft.ifft2(f * np.exp(-2 * (np.pi**2) * ((kx * sx) ** 2 + (ky * sy) ** 2))))
    return v / (v.std() * 2.2)


def wander(n: int, s: float, seed: int) -> Grid:
    """The same along one line."""
    f = np.fft.fft(np.random.default_rng(seed).standard_normal(n))
    v = np.real(np.fft.ifft(f * np.exp(-2 * (np.pi * np.fft.fftfreq(n) * s) ** 2)))
    return v / v.std()


def step(a: float, b: float, v: Grid) -> Grid:
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name: str, image: Image.Image, **options: int | bool) -> None:
    path = OUT / f"{name}.webp"
    image.save(path, method=6, **options)
    print(name, image.size, path.stat().st_size, "bytes")


def alpha(a: Grid) -> Image.Image:
    """A black shape. `a` says how solid it is, from 0 to 1."""
    z = np.zeros((*a.shape, 4), np.uint8)
    z[..., 3] = np.clip(a * 255, 0, 255).round()
    return Image.fromarray(z, "RGBA")


# ------------------------------------------------------------------ paper


def fibers(
    n: int,
    count: int,
    seed: int,
    length: tuple[int, int] = (20, 90),
    lean: float | None = None,
    width: float = 0.8,
) -> Grid:
    """Long mulberry fibers: curved hairs that wrap round the edges."""
    r = np.random.default_rng(seed)
    a = np.zeros((n, n), np.float32)
    for _ in range(count):
        x, y = r.uniform(0, n, 2)
        angle = r.uniform(0, np.pi) if lean is None else lean + r.normal(0, 0.28)
        size = r.uniform(*length)
        bend = r.normal(0, 0.018)
        strength = r.uniform(0.35, 1)
        for i in np.arange(0, size, 0.5):
            angle += bend * 0.5 + r.normal(0, 0.012)
            x += np.cos(angle) * 0.5
            y += np.sin(angle) * 0.5
            fade = np.sin(np.pi * i / size) ** 0.5
            ix, iy = int(np.floor(x)), int(np.floor(y))
            fx, fy = x - ix, y - iy
            for dx, dy, w in (
                (0, 0, (1 - fx) * (1 - fy)),
                (1, 0, fx * (1 - fy)),
                (0, 1, (1 - fx) * fy),
                (1, 1, fx * fy),
            ):
                at = (iy + dy) % n, (ix + dx) % n
                a[at] = max(a[at], w * strength * fade * width)
    return a


def paper(kind: str, n: int, seed: int) -> Grid:
    """How much lighter or darker the paper is at each point, about -1 to 1."""
    fine = noise(n, 0.7, 0.7, seed)
    cloud = noise(n, 40, 40, seed + 1) * 0.12
    down = np.pi / 2
    if kind == "kraft":  # Rainier. Straight grain down the sheet, as on a cedar block.
        grain = noise(n, 0.55, 34, seed + 2) * 0.62 + noise(n, 1.6, 90, seed + 3) * 0.42
        hair = fibers(n, 70, seed + 4, (30, 130), down) - fibers(n, 60, seed + 5, (20, 80), down)
    elif kind == "linen":  # Orcas Island. A fine weave both ways, with loose fibers.
        grain = noise(n, 0.5, 12, seed + 2) * 0.42 + noise(n, 12, 0.5, seed + 3) * 0.42
        hair = fibers(n, 120, seed + 4) - fibers(n, 70, seed + 5)
    else:  # Bainbridge. Laid paper: lines across, and long fibers.
        laid = np.sin(np.arange(n) / n * 2 * np.pi * (n // 8))[:, None] * 0.16
        grain = noise(n, 40, 0.6, seed + 2) * 0.55 + laid
        hair = fibers(n, 100, seed + 4, (30, 110), 0.1) - fibers(n, 60, seed + 5, (20, 90))
    v = fine * 0.40 + cloud + grain * 0.8 + hair * 1.05
    # Even out the big patches, so the eye can't find where the tile repeats.
    k = np.hypot(*np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n)))
    v = np.real(np.fft.ifft2(np.fft.fft2(v) * (1 - 0.85 * np.exp(-((k * n / 7) ** 2)))))
    return np.clip(v, -1.6, 1.6) / 1.6


def tile(name: str, kind: str, seed: int) -> None:
    """The paper as light and dark fibers over nothing, in a few levels to keep it small."""
    levels = 6
    q = np.round(np.clip(paper(kind, 384, seed) * 1.15, -1, 1) * levels) / levels
    a = np.where(q > 0, q * 0.5, -q * 0.34)
    rgb = np.where(q[..., None] > 0, np.array([255, 247, 228]), np.array([46, 34, 20]))
    rgb = np.where(a[..., None] == 0, 0, rgb)
    image = Image.fromarray(np.dstack([rgb, a * 255]).astype(np.uint8), "RGBA")
    save(name, image, lossless=True, quality=100)


def uneven(name: str, seed: int, sx: float, sy: float, much: float) -> None:
    """Ink that took more in some places: soft brown patches, never lighter than the color."""
    v = noise(256, sx, sy, seed) * 0.7 + noise(256, sx * 0.3, sy * 0.3, seed + 1) * 0.3
    small = Image.fromarray((np.clip(v * 0.5 + 0.5, 0, 1) * 255).astype(np.uint8))
    v = np.asarray(small.resize((128, 128), Image.LANCZOS)) / 255.0
    v = (v - v.min()) / (v.max() - v.min())
    z = np.zeros((128, 128, 4), np.uint8)
    z[..., :3] = (58, 36, 14)
    z[..., 3] = np.round(v * much * 255)
    save(name, Image.fromarray(z, "RGBA"), quality=40, alpha_quality=95, exact=True)


# ------------------------------------------------------------------ edges


def edge(name: str, seed: int, rough: float = 3.2, bristle: int = 5) -> None:
    """The top edge of a printed block. Solid below, dry at the lip."""
    w, h, base = 640, 30, 13
    top = base + wander(w, 22, seed) * rough * 0.7 + wander(w, 3.5, seed + 1) * rough * 0.35
    top = top + wander(w, 0.8, seed + 2) * 0.7
    y = np.arange(h)[:, None] + 0.5
    a = np.clip(y - top[None] + 0.5, 0, 1)
    specks = noise(w, 5, 0.6, seed + 3)[:h] * 0.6 + noise(w, 0.7, 0.7, seed + 4)[:h] * 0.6
    dry = np.clip(1 - (y - top[None]) / bristle, 0, 1)
    a = a * (1 - (specks > 0.75 - dry * 0.7) * dry * 0.85)
    a[-4:] = 1
    save(name, alpha(np.round(a * 12) / 12), lossless=True, quality=100)


def fade(name: str, seed: int) -> None:
    """Where a picture runs out into the paper: a soft gradation, broken up by the grain.

    It is solid at the bottom.
    """
    w, h = 640, 96
    r = np.random.default_rng(seed)
    ky, kx = np.meshgrid(np.fft.fftfreq(h * 2), np.fft.fftfreq(w), indexing="ij")

    def grain(sx: float, sy: float) -> Grid:
        f = np.fft.fft2(r.standard_normal((h * 2, w)))
        v = np.real(np.fft.ifft2(f * np.exp(-2 * np.pi**2 * ((kx * sx) ** 2 + (ky * sy) ** 2))))[:h]
        return v / v.std()

    along, specks = grain(9, 0.6), grain(0.7, 0.7)
    y = np.linspace(0, 1, h)[:, None]
    middle = np.sin(np.pi * np.clip(y, 0, 1)) ** 0.7
    a = step(0, 1, y + (along * 0.10 + specks * 0.07) * middle)
    a[-3:] = 1
    a[:2] = 0
    save(name, alpha(np.round(a * 24) / 24), quality=50, alpha_quality=80)


def sides(n: int, rim: list[Grid]) -> tuple[Grid, Grid, Grid]:
    """How far each pixel is inside four wavering sides, and its place from the middle."""
    y, x = np.mgrid[0:n, 0:n] + 0.5
    inside = np.minimum.reduce([x - rim[0], n - rim[1] - x, y - rim[2], n - rim[3] - y])
    return inside, np.abs(x - n / 2), np.abs(y - n / 2)


def ragged(name: str, seed: int, corner: int, much: float) -> None:
    """A cut piece of paper as a nine-part mask at three times its size: ragged, a clear rim.

    The sides repeat every `n - 2 * part` pixels, so a mask with `round` shows no seam.
    """
    n, part = 360, 72
    run = n - 2 * part
    y, x = np.mgrid[0:n, 0:n] + 0.5

    def rim(k: int, t: Grid) -> Grid:
        line = wander(run, 26, seed + k) * 0.5 + wander(run, 6, seed + k + 9) * 0.45
        line = (line + wander(run, 1.6, seed + k + 18) * 0.3) * much
        return 5 * 1.2 + line[(t - part).astype(int) % run]

    inside, cx, cy = sides(n, [rim(0, y), rim(1, y), rim(2, x), rim(3, x)])
    cx, cy = cx - (n / 2 - corner - 5), cy - (n / 2 - corner - 5)
    wobble = rim(0, y + x) * 0.6 - 3.6
    arc = corner - np.hypot(np.maximum(cx, 0), np.maximum(cy, 0)) - wobble
    inside = np.where((cx > 0) & (cy > 0), np.minimum(inside + 2, arc), inside)
    a = np.clip(inside + 0.5, 0, 1)
    save(name, alpha(np.round(a * 12) / 12), lossless=True, quality=100)


def rings(name: str, seed: int) -> None:
    """Three depth lines around a card, each with a wander of its own, as a nine-part mask."""
    n, part = 480, 108
    run = n - 2 * part
    y, x = np.mgrid[0:n, 0:n] + 0.5

    def rim(first: int, at: int, j: int, t: Grid) -> Grid:
        line = wander(run, 26, first + j) * 0.55 + wander(run, 7, first + j + 40) * 0.4
        return at + (line * 1.7)[(t - part).astype(int) % run]

    a = np.zeros((n, n))
    for k, (at, corner, ink) in enumerate(((5, 88, 0.5), (17, 76, 0.75), (29, 64, 1))):
        first = seed + 7 * k
        d, cx, cy = sides(n, [rim(first, at, j, y if j < 2 else x) for j in range(4)])
        cx, cy = cx - (n / 2 - corner - at), cy - (n / 2 - corner - at)
        arc = corner - np.hypot(np.maximum(cx, 0), np.maximum(cy, 0))
        d = np.where((cx > 0) & (cy > 0), arc, d)
        a = np.maximum(a, np.clip(2.1 - np.abs(d), 0, 1) * ink)
    save(name, alpha(np.round(a * 12) / 12), lossless=True, quality=100)


# ------------------------------------------------------------------ shapes


def sun(name: str, seed: int) -> None:
    """A disc cut by hand and printed on dry paper.

    It has a wavering rim, specks, and less ink toward the bottom.
    """
    n = 300
    y, x = np.mgrid[0:n, 0:n] + 0.5
    dx, dy = (x - n / 2) / (n / 2), (y - n / 2) / (n / 2)
    angle = ((np.arctan2(dy, dx) / (2 * np.pi)) % 1 * 720).astype(int) % 720
    rim = 0.955 + wander(720, 40, seed) * 0.006 + wander(720, 6, seed + 1) * 0.004
    rim = rim + wander(720, 1.2, seed + 2) * 0.003
    a = np.clip((rim[angle] - np.hypot(dx, dy)) * n / 2 + 0.5, 0, 1)
    g = noise(n, 0.8, 0.8, seed + 3) * 0.7 + noise(n, 1, 9, seed + 4) * 0.45
    g = g + noise(n, 14, 14, seed + 5) * 0.5
    ink = 1 - np.clip(g - 0.52 + dy * 0.10, 0, 1) * 0.9
    ink = ink * (0.97 - 0.13 * step(0.1, 1, dy))
    save(name, alpha(np.round(a * ink * 20) / 20), quality=50, alpha_quality=90)


def trees(name: str) -> None:
    """The low part of the forest as a strip that repeats, shape only: the top of the bar."""
    a = np.asarray(Image.open(ART / "r-firs.webp"))[..., 3] / 255.0
    h, w = a.shape
    a = a[int(h * 0.52) : int(h * 0.985), : int(w * 0.70)]
    a = np.concatenate([a, a[:, ::-1]], 1)
    small = Image.fromarray((a * 255).astype(np.uint8))
    small = small.resize((1100, round(a.shape[0] * 1100 / a.shape[1])), Image.LANCZOS)
    a = np.asarray(small) / 255.0
    save(name, alpha(np.round(a * 8) / 8), lossless=True, quality=100)


if __name__ == "__main__":
    tile("r-paper", "kraft", 3)
    tile("o-paper", "linen", 5)
    tile("b-paper", "laid", 9)
    uneven("r-ink", 4, 5, 34, 0.17)
    uneven("o-ink", 6, 20, 16, 0.12)
    uneven("b-ink", 8, 40, 5, 0.15)
    edge("r-edge", 21)
    edge("o-edge", 23, rough=3.8, bristle=8)
    edge("b-edge", 25, rough=1.6, bristle=6)
    ragged("r-cut", 41, 9, 2.6)
    ragged("o-cut", 43, 64, 2.2)
    ragged("b-cut", 45, 9, 1.7)
    rings("o-rings", 47)
    fade("fade", 12)
    sun("sun", 31)
    trees("r-trees")
