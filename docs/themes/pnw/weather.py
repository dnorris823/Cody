"""The rain and the snow, from numbers: two tiles that repeat without a seam.

Run it with the folder to write to: python weather.py ../../../app/src/themes/pnw/art
"""

import math
import random
import sys
from pathlib import Path


def short(value: float) -> str:
    return f"{value:.1f}".rstrip("0").rstrip(".")


def rain(path: Path, width: int, height: int, count: int, low: int, high: int) -> None:
    """Lines cut straight up and down. The box they are in leans."""
    r = random.Random(5)  # noqa: S311
    cuts: dict[str, list[str]] = {}
    for k in range(count):
        x = (k + r.uniform(0.1, 0.9)) * width / count
        y = r.uniform(0, height)
        length = r.uniform(low, high)
        thick = r.choice((".5", ".7", ".9"))
        for up in (0, -height):
            if y + up + length > 0:
                lean = short(r.uniform(-0.8, 0.8))
                line = f"M{short(x)} {short(y + up)}l{lean} {short(length)}"
                cuts.setdefault(thick, []).append(line)
    paths = "".join(f'<path stroke-width="{s}" d="{"".join(p)}"/>' for s, p in cuts.items())
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'fill="none" stroke="#000" stroke-linecap="round"><title>Rain</title>{paths}</svg>'
    )


def snow(path: Path, size: int, count: int) -> None:
    """Flakes with uneven edges, none too near another."""
    r = random.Random(9)  # noqa: S311
    flakes: list[tuple[float, float]] = []
    drawn = ""
    while len(flakes) < count:
        x, y = r.uniform(4, size - 4), r.uniform(4, size - 4)
        big = r.uniform(1, 2.6) * (1 if r.random() < 0.8 else 1.5)
        if any((x - a) ** 2 + (y - b) ** 2 <= 190 for a, b in flakes):
            continue
        flakes.append((x, y))
        sides, turn = r.randint(5, 7), r.random()
        corners = [
            (
                x + big * r.uniform(0.78, 1.15) * math.cos((i / sides + turn) * math.tau),
                y + big * r.uniform(0.78, 1.15) * math.sin((i / sides + turn) * math.tau),
            )
            for i in range(sides)
        ]
        drawn += "M" + "L".join(f"{short(a)} {short(b)}" for a, b in corners) + "z"
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}">'
        f'<title>Snow</title><path stroke="#000" stroke-width=".6" stroke-linejoin="round" '
        f'd="{drawn}"/></svg>'
    )


if __name__ == "__main__":
    art = Path(sys.argv[1])
    rain(art / "w-rain.svg", 320, 260, 44, 30, 110)
    snow(art / "w-snow.svg", 280, 74)
