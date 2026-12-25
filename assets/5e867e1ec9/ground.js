// Where things on the grass are in the film, and back. The camera never moved, so ten numbers describe it (see engine/university.py).
// Pitch places are in metres: x along the pitch from the left goal line, y across it from the near touchline.
const CAM = [
    51.179599764770416, -15.810265904285071, 7.520584893278884, 0.01342800515499856, 0.31290757491777754,
    -0.010618220521131828, 1528.6699010089496, 1591.4112053439721, 2031.4737871067932, 506.6598197722235,
  ],
  CROP = 90;
export const LENGTH = 105,
  WIDTH = 68;
const [X, Y, Z, A, B, C, FX, FY, U0, V0] = CAM,
  [ca, sa, cb, sb, cc, sc] = [Math.cos(A), Math.sin(A), Math.cos(B), Math.sin(B), Math.cos(C), Math.sin(C)];
const times = (p, q) => p.map((row) => q[0].map((_, j) => row.reduce((s, v, k) => s + v * q[k][j], 0)));
const R = times(
  times(
    [
      [cc, -sc, 0],
      [sc, cc, 0],
      [0, 0, 1],
    ],
    [
      [1, 0, 0],
      [0, cb, -sb],
      [0, sb, cb],
    ],
  ),
  [
    [ca, 0, -sa],
    [0, 1, 0],
    [sa, 0, ca],
  ],
);
/** A place on the grass, in film pixels. */
export function toFilm(x, y) {
  const w = [x - X, Z, y - Y],
    r = R.map((row) => row[0] * w[0] + row[1] * w[1] + row[2] * w[2]);
  return [U0 + FX * Math.atan2(r[0], r[2]), V0 + FY * Math.asin(r[1] / Math.hypot(...r)) - CROP];
}
/** A film pixel, as a place on the grass. Null above the horizon. */
export function toPitch(u, v) {
  const a = (u - U0) / FX,
    b = (v + CROP - V0) / FY,
    r = [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)],
    d = [0, 1, 2].map((j) => r[0] * R[0][j] + r[1] * R[1][j] + r[2] * R[2][j]);
  return d[1] <= 0 ? null : [X + (d[0] * Z) / d[1], Y + (d[2] * Z) / d[1]];
}
export const area = (p) =>
  Math.abs(
    p.reduce((s, [x, y], i) => {
      const [x2, y2] = p[(i + 1) % p.length];
      return s + x * y2 - x2 * y;
    }, 0),
  ) / 2;
/** The smallest outline around a set of places. */
export function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half([...p].reverse())];
}
/** The part of the pitch nearer to each player than to anyone else: the whole pitch, cut by the halfway line to every other player. */
export function cells(points) {
  return points.map(([px, py], i) => {
    let shape = [
      [0, 0],
      [LENGTH, 0],
      [LENGTH, WIDTH],
      [0, WIDTH],
    ];
    points.forEach(([qx, qy], j) => {
      if (i === j || (px === qx && py === qy)) return;
      const nx = qx - px,
        ny = qy - py,
        c = (nx * (px + qx)) / 2 + (ny * (py + qy)) / 2,
        side = ([x, y]) => nx * x + ny * y - c,
        out = [];
      shape.forEach((a, k) => {
        const b = shape[(k + 1) % shape.length],
          s = side(a),
          t = side(b);
        if (s <= 0) out.push(a);
        if (s * t < 0) {
          const m = s / (s - t);
          out.push([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]);
        }
      });
      shape = out;
    });
    return shape;
  });
}
