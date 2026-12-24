// Two helpers for the parts that are drawn from numbers: the line of days, the checks and
// the stars.

/** The same numbers every time for one seed, so a ridge never jumps about. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Point = [x: number, y: number];

/** A line through `points`, broken up the way rock is: more on long runs, less on short ones. */
export function broken(points: Point[], seed: number, rough = 0.18, depth = 4): Point[] {
  const r = random(seed);
  let line = points;
  for (let d = 0; d < depth; d++) {
    const next: Point[] = [line[0] as Point];
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1] as Point;
      const [bx, by] = line[i] as Point;
      const run = Math.hypot(bx - ax, by - ay);
      const at = 0.35 + r() * 0.3;
      if (run > 3)
        next.push([ax + (bx - ax) * at, ay + (by - ay) * at + (r() - 0.5) * run * rough]);
      next.push([bx, by]);
    }
    line = next;
  }
  return line;
}
