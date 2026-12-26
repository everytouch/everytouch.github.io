// From places of a ball to physics. The first half fits the Physics Lab's forces to any flight; the build uses it for the tracked games (engine/flights.mjs)
// and the Your kick page for a phone video. The second half is about the phone: pixels to meters, and how far off the answer could be. No page code in here.
import { AIR, AREA, BALL, G, CD, step, axisOf } from './physics.js';

/** Where the ball would be at each time, for a launch point, a launch velocity, two lift coefficients (backspin and sidespin), a drag coefficient and gravity. */
export function model(q, times, rho = AIR, h = 0.04) {
  const [x, y, z, vx, vy, vz, up = 0, side = 0, cd = CD, g = G] = q,
    K = (0.5 * rho * AREA) / BALL.m,
    run = Math.hypot(vx, vy) || 1,
    a = (vy / run) * up,
    b = (-vx / run) * up,
    out = new Array(times.length * 3);
  let p = [x, y, z],
    v = [vx, vy, vz],
    now = 0,
    n = 0;
  const acc = ([i, j, k]) => {
    const s = K * Math.hypot(i, j, k);
    return [s * (b * k - side * j - cd * i), s * (side * i - a * k - cd * j), s * (a * j - b * i - cd * k) - g];
  }; // drag against the motion, lift = spin axis × motion
  for (const T of times) {
    while (now < T - 1e-9) {
      const d = Math.min(h, T - now),
        go = (u, w, f) => [u[0] + w[0] * f, u[1] + w[1] * f, u[2] + w[2] * f],
        a1 = acc(v),
        v2 = go(v, a1, d / 2),
        a2 = acc(v2),
        v3 = go(v, a2, d / 2),
        a3 = acc(v3),
        v4 = go(v, a3, d),
        a4 = acc(v4);
      p = p.map((c, i) => c + (d * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i])) / 6);
      v = v.map((c, i) => c + (d * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i])) / 6);
      now += d;
    }
    out[n++] = p[0];
    out[n++] = p[1];
    out[n++] = p[2];
  }
  return out;
}
/** Solves A x = b. */
export function solve(A, b) {
  const n = b.length,
    M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let m = i;
    for (let j = i; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[m][i])) m = j;
    [M[i], M[m]] = [M[m], M[i]];
    for (let j = 0; j < n; j++)
      if (j !== i) {
        const f = M[j][i] / M[i][i];
        for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k];
      }
  }
  return M.map((r, i) => r[n] / r[i]);
}
/** Least squares by Levenberg and Marquardt's method. free: which of the ten numbers may change. Gives the numbers, the usual miss in meters, and what is needed to say how sure they are. */
export function fit(path, times, start, free, rho = AIR) {
  const seen = path.flat(),
    full = (q) => {
      const a = [...start];
      free.forEach((k, i) => {
        a[k] = q[i];
      });
      return a;
    },
    off = (q) => model(full(q), times, rho).map((c, i) => c - seen[i]),
    sum = (e) => e.reduce((s, c) => s + c * c, 0),
    slopes = (q, e) =>
      free.map((_, i) => {
        const h = 1e-4 * Math.max(1, Math.abs(q[i])),
          p = [...q];
        p[i] += h;
        return off(p).map((c, k) => (c - e[k]) / h);
      }),
    square = (J) => J.map((a) => J.map((b) => a.reduce((x, c, k) => x + c * b[k], 0)));
  let q = free.map((k) => start[k]),
    e = off(q),
    s = sum(e),
    damp = 1e-3;
  for (let round = 0; round < 40; round++) {
    const J = slopes(q, e),
      A = square(J),
      b = J.map((a) => -a.reduce((x, c, k) => x + c * e[k], 0));
    let better = false;
    for (let t = 0; t < 8; t++) {
      const d = solve(
          A.map((r, i) => r.map((c, j) => (i === j ? c * (1 + damp) + 1e-12 : c))),
          b,
        ),
        p = q.map((c, i) => c + d[i]),
        e2 = off(p),
        s2 = sum(e2);
      if (s2 < s) {
        better = (s - s2) / s > 1e-7;
        q = p;
        e = e2;
        s = s2;
        damp /= 5;
        break;
      }
      damp *= 5;
    }
    if (!better) break;
  }
  return { q: full(q), miss: Math.sqrt(s / path.length), off: e, normal: () => square(slopes(q, e)) };
}
export const PLAIN = [0, 1, 2, 3, 4, 5],
  LAB = [...PLAIN, 6, 7, 8],
  WITH_G = [...LAB, 9];

/* ---------- One phone on the side ---------- */
export const KINDS = {
  throw: { free: [1, 2, 4, 5, 9], cd: 0.45, name: 'A throw' }, // a slow ball: no spin, the drag of a slow ball, gravity left open
  kick: { free: [1, 2, 4, 5, 6, 8], cd: CD, name: 'A kick' }, // a fast ball: gravity known, lift and drag left open
};
/** How far off each thing we have to trust could be. The page says these out loud. */
export const DOUBT = {
  click: 1.5, // pixels, at each end of the marked length, unless the page says the picture was shown smaller
  tape: 0.01, // of the length typed in
  turn: 3, // degrees toward or away from the camera, when nobody says where the ball came down
  told: 1, // the same, when they do
  lean: 2, // degrees the phone looks up or down
  slow: 0.08, // the drag number of a slow ball
};
const RAD = Math.PI / 180;
/**
 * Pixels to meters and back. The ball flies in an upright plane; the camera stands `far` meters from the place where the marks are.
 * set: { a, b: the ends of the known length in pixels, length, upright, far, w, h, turn, lean }.
 * turn: degrees the ball comes toward the camera. lean: degrees the phone looks up. first, last: two places of the flight in pixels.
 * meters(point) gives [distance along the flight, height above the lower mark]; pixels([distance, height]) goes the other way.
 */
export function lens(set, first, last) {
  const { a, b, length, upright, far, w, h, turn = 0, lean = 0 } = set,
    d = [b[0] - a[0], b[1] - a[1]],
    long = Math.hypot(...d);
  let ex = upright ? [-d[1] / long, d[0] / long] : [d[0] / long, d[1] / long];
  if (ex[0] < 0) ex = ex.map((c) => -c);
  const ez = [ex[1], -ex[0]], // up is up in the picture
    [cl, sl, tt, ct] = [Math.cos(lean * RAD), Math.sin(lean * RAD), Math.tan(turn * RAD), Math.cos(turn * RAD)];
  let f = (long / length) * far;
  const ray = ([x, y]) => {
      const X = x - w / 2,
        Y = y - h / 2,
        u = (X * ex[0] + Y * ex[1]) / f,
        v = (X * ez[0] + Y * ez[1]) / f,
        deep = cl - v * sl;
      return [u / deep, (sl + v * cl) / deep];
    },
    flat = (p) => ray(p).map((c) => c * far);
  for (let i = 0; i < 4; i++) {
    const [p, q] = [flat(a), flat(b)];
    f *= Math.hypot(p[0] - q[0], p[1] - q[1]) / length;
  }
  const ground = Math.min(flat(a)[1], flat(b)[1]),
    x0 = flat(first)[0],
    way = flat(last)[0] >= x0 ? 1 : -1;
  return {
    meters(p) {
      const [u, v] = ray(p),
        x = (u * (far + way * x0 * tt)) / (1 + way * u * tt),
        deep = far - way * (x - x0) * tt;
      return [(way * (x - x0)) / ct, v * deep - ground];
    },
    pixels([along, high]) {
      const x = x0 + way * along * ct,
        deep = far - way * (x - x0) * tt,
        s = (high + ground) / deep,
        v = (s * cl - sl) / (cl + s * sl),
        u = (x / deep) * (cl - v * sl);
      return [w / 2 + f * (u * ex[0] + v * ez[0]), h / 2 + f * (u * ex[1] + v * ez[1])];
    },
  };
}
/**
 * Slow motion often reaches a computer as an ordinary film that plays 2, 4 or 8 times slower than life. Then gravity looks far too weak, more than the strongest
 * spin could explain. Gives how many times slower the film most likely is, or null when nothing looks wrong. points, set: as in measure().
 */
export function slowed(points, set) {
  const eye = lens(set, points[0].slice(1), points.at(-1).slice(1)),
    t0 = points[0][0],
    l = points.map(([t, ...p]) => [t - t0, ...eye.meters(p)]),
    curve = (k) => {
      const S = [0, 1, 2, 3, 4].map((n) => l.reduce((s, p) => s + p[0] ** n, 0)),
        b = [0, 1, 2].map((n) => l.reduce((s, p) => s + p[k] * p[0] ** n, 0));
      return solve(
        [0, 1, 2].map((i) => [S[i], S[i + 1], S[i + 2]]),
        b,
      );
    },
    [, vy] = curve(1),
    [, vz, half] = curve(2),
    T = l.at(-1)[0],
    v2 = vy ** 2 + (vz + half * T) ** 2,
    // The lift number this film would need if it were k times slower than life.
    need = (k) => (G + 2 * half * k * k) / (((0.5 * AIR * AREA) / BALL.m) * v2 * k * k);
  if (need(1) < 0.55) return null;
  return [2, 4, 8].find((k) => Math.abs(need(k)) < 0.42) ?? null;
}
/** Leaves out the few dots that lie far from the smooth path of the others, such as one that landed on a shoe. Keeps at least nine in ten. */
export function tidy(points, r) {
  const n = 7,
    off = points.map((p, i) => {
      const a = Math.max(0, Math.min(points.length - 2 * n - 1, i - n)),
        near = points.slice(a, a + 2 * n + 1).filter((q) => q !== p);
      if (near.length < 6) return 0;
      const mid = near.reduce((s, q) => s + q[0], 0) / near.length;
      return Math.hypot(
        ...[1, 2].map((k) => {
          const S = [0, 1, 2, 3, 4].map((e) => near.reduce((s, q) => s + (q[0] - mid) ** e, 0)),
            c = solve(
              [0, 1, 2].map((e) => [S[e], S[e + 1], S[e + 2]]),
              [0, 1, 2].map((e) => near.reduce((s, q) => s + q[k] * (q[0] - mid) ** e, 0)),
            ),
            t = p[0] - mid;
          return p[k] - c[0] - c[1] * t - c[2] * t * t;
        }),
      );
    }),
    usual = [...off].sort((a, b) => a - b)[off.length >> 1],
    limit = Math.max(6 * usual, 0.3 * r),
    out = off
      .map((d, i) => [d, i])
      .filter(([d]) => d > limit)
      .sort((a, b) => b[0] - a[0])
      .slice(0, Math.floor(points.length / 10))
      .map(([, i]) => i);
  return points.filter((_, i) => !out.includes(i));
}
/** A first guess from the first few places. */
function guess(path, times, kind) {
  const n = Math.max(2, Math.min(path.length - 1, Math.round(path.length / 5))),
    T = times[n] - times[0];
  return [
    0,
    ...path[0].slice(1),
    0,
    (path[n][1] - path[0][1]) / T,
    (path[n][2] - path[0][2]) / T + (G * T) / 2,
    0,
    0,
    KINDS[kind].cd,
    G,
  ];
}
/** Where a launch would come down with the same air and spin, in meters from the first place, and how high it gets. */
export function carry(q, rho = AIR) {
  const air = { g: q[9], rho, cd: q[8], cl: Math.abs(q[6]) };
  let p = q.slice(0, 3),
    v = q.slice(3, 6),
    top = p[2];
  for (let i = 0; i < 1200 && (p[2] > BALL.r || v[2] > 0); i++) {
    [p, v] = step(p, v, axisOf(q), 0.01, air);
    top = Math.max(top, p[2]);
  }
  return { far: p[1] - q[1], top };
}
const LOOK = {
  g: (q) => q[9],
  speed: (q) => Math.hypot(q[4], q[5]),
  up: (q) => Math.atan2(q[5], q[4]) / RAD,
  lift: (q) => q[6],
  cd: (q) => q[8],
  far: (q, rho) => carry(q, rho).far,
};
/**
 * The whole answer for one film. points: [[seconds, x, y] …] in real seconds and pixels.
 * Gives { q, miss, n, time, path, line, drawn, is: { speed: [value, plus or minus], … }, why: { g: [[reason, plus or minus] …] } }.
 */
export function measure({ points, set, kind, rho = AIR, open = false }) {
  const t0 = points[0][0],
    times = points.map((p) => p[0] - t0),
    spots = points.map((p) => [p[1], p[2]]),
    { cd } = KINDS[kind],
    free = open ? [...KINDS.kick.free, 9] : KINDS[kind].free;
  const run = (change = {}, drag = cd) => {
    const eye = lens({ ...set, ...change }, spots[0], spots.at(-1)),
      path = spots.map((p) => [0, ...eye.meters(p)]),
      start = guess(path, times, kind);
    start[8] = drag;
    return { eye, path, ...fit(path, times, start, free, rho) };
  };
  const best = run(),
    n = points.length,
    look = kind === 'throw' ? ['g', 'speed', 'up'] : open ? ['g'] : ['speed', 'up', 'lift', 'cd', 'far'],
    read = (q) => Object.fromEntries(look.map((k) => [k, LOOK[k](q, rho)])),
    here = read(best.q);
  // Misses that come in runs, not at random, say less than their number: count them as fewer.
  const errs = [1, 2].map((k) => best.off.filter((_, i) => i % 3 === k)),
    runs = Math.max(
      0,
      ...errs.map((e) => e.slice(1).reduce((s, c, i) => s + c * e[i], 0) / (e.reduce((s, c) => s + c * c, 0) || 1)),
    ),
    noise =
      (best.off.reduce((s, c) => s + c * c, 0) / Math.max(1, 2 * n - free.length)) *
      ((1 + Math.min(0.92, runs)) / (1 - Math.min(0.92, runs))),
    N = best.normal(),
    cov = N.map((_, i) =>
      solve(
        N,
        N.map((__, j) => Number(i === j)),
      ),
    ),
    slope = Object.fromEntries(look.map((k) => [k, []]));
  free.forEach((k) => {
    const h = 1e-4 * Math.max(1, Math.abs(best.q[k])),
      q = [...best.q];
    q[k] += h;
    const there = read(q);
    for (const m of look) slope[m].push((there[m] - here[m]) / h);
  });
  const reasons = [
    [
      'Finding the ball',
      (k) =>
        2 *
        Math.sqrt(
          Math.max(
            0,
            slope[k].reduce((s, a, i) => s + slope[k].reduce((u, b, j) => u + a * b * cov[i][j], 0), 0) * noise,
          ),
        ),
    ],
  ];
  const sway = (name, one, two) => {
    const [a, b] = [read(one.q), read(two.q)];
    reasons.push([name, (k) => Math.abs(a[k] - b[k]) / 2]);
  };
  const long = Math.hypot(set.b[0] - set.a[0], set.b[1] - set.a[1]),
    part = Math.hypot(((set.click ?? DOUBT.click) * Math.SQRT2) / long, DOUBT.tape),
    turn = set.turn ?? 0,
    by = set.told ? DOUBT.told : DOUBT.turn;
  sway('The length you marked', run({ length: set.length * (1 + part) }), run({ length: set.length * (1 - part) }));
  sway('The ball coming toward the camera or going away', run({ turn: turn + by }), run({ turn: turn - by }));
  sway('The phone leaning', run({ lean: DOUBT.lean }), run({ lean: -DOUBT.lean }));
  if (kind === 'throw') sway('Air drag on a slow ball', run({}, cd + DOUBT.slow), run({}, cd - DOUBT.slow));
  const why = Object.fromEntries(look.map((k) => [k, reasons.map(([name, by]) => [name, by(k)])])),
    is = Object.fromEntries(look.map((k) => [k, [here[k], Math.hypot(...why[k].map((r) => r[1]))]]));
  const line = Array.from({ length: 61 }, (_, i) => (i / 60) * times.at(-1)),
    drawn = model(best.q, line, rho);
  return {
    q: best.q,
    miss: best.miss,
    n,
    time: times.at(-1),
    path: best.path.map(([, y, z], i) => [times[i], y, z]),
    line: line.map((t, i) => [t, drawn[i * 3 + 1], drawn[i * 3 + 2]]),
    drawn: line.map((_, i) => best.eye.pixels([drawn[i * 3 + 1], drawn[i * 3 + 2]])), // the same line, in the picture
    is,
    why,
  };
}
