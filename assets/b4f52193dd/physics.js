// The physics behind the Physics Lab. There is no page code in here, so the tests and the data builder can run all of it.
// Units everywhere: meters, seconds, kilograms, newtons, radians per second. Axes: x to the right, y toward the goal, z up.

// ---------- The ball ----------
// Size and mass: Goff and Carré (2012). Drag and Magnus coefficients: wind-tunnel fits by Carré, Goodwill and Haake (2005).
export const BALL = { m: 0.424, r: 0.109 },
  AREA = Math.PI * BALL.r ** 2;
export const G = 9.8,
  AIR = 1.2,
  VISCOSITY = 1.54e-5 * AIR; // kg/m³, and Pa·s
export const CD = 0.22,
  CL_MAX = 0.35,
  DRAG_JUMP = 135000; // below this Reynolds number the drag coefficient climbs toward 0.5
export const GOAL = { width: 7.32, height: 2.44 },
  WALL = 9.15;
export const TURN = 2 * Math.PI; // one full turn in radians

/** Thinner air at height: NASA's Earth atmosphere model, scaled so that sea level has the 1.2 kg/m³ the ball was measured in. */
export function airAt(h) {
  const rho = (z) => {
    const T = 15.04 - 0.00649 * z;
    return (101.29 * ((T + 273.1) / 288.08) ** 5.256) / (0.2869 * (T + 273.1));
  };
  return (AIR * rho(h)) / rho(0);
}
export const PLACES = {
  sea: { name: 'Sea level', g: G, rho: AIR },
  mexico: { name: 'Mexico City, 2,241 m up', g: G, rho: airAt(2241) },
  lapaz: { name: 'La Paz, 3,582 m up', g: G, rho: airAt(3582) },
  moon: { name: 'The Moon, no air', g: 1.62, rho: 0 },
};
export const reynolds = (v, rho = AIR) => (rho * v * 2 * BALL.r) / VISCOSITY;
/** How strongly spin turns the ball. At match speeds the wind-tunnel fit depends on the spin alone: 0.35(1 − e^(−ω/27)) in sea-level air. */
export const magnus = (w, rho = AIR) =>
  CL_MAX * (1 - Math.exp((-2.39e-5 * 2 * BALL.r ** 2 * Math.abs(w) * rho) / VISCOSITY));

/** The other way around: the spin, in radians per second, that gives this much lift. Nothing above the formula's limit. */
export const spinFor = (cl, rho = AIR) =>
  cl >= CL_MAX * 0.995 ? null : (-Math.log(1 - cl / CL_MAX) * VISCOSITY) / (2.39e-5 * 2 * BALL.r ** 2 * rho);

const size = (a) => Math.hypot(a[0], a[1], a[2]);
/** The spin axis of a measured kick, from the numbers in kicks.json: backspin turns around a level line at right angles to the way the ball leaves, sidespin around an upright one. engine/flights.mjs fits the kicks this way. */
export const axisOf = ([, , , vx, vy, , up, side]) => {
  const run = Math.hypot(vx, vy) || 1;
  return [(vy / run) * up, (-vx / run) * up, side];
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The three forces on a flying ball, in newtons. `on` switches each of them: { gravity, drag, magnus }. A lift coefficient `cl` in the air replaces the one worked out from the spin. */
export function forces(v, w, { g = G, rho = AIR, cd = CD, cl } = {}, on = {}) {
  const s = size(v),
    turn = size(w),
    push = 0.5 * rho * AREA * s,
    zero = [0, 0, 0];
  return {
    gravity: on.gravity === false ? zero : [0, 0, -BALL.m * g],
    drag: on.drag === false || !s ? zero : v.map((c) => -push * cd * c), // ½ρC_D A v², against the motion
    magnus:
      on.magnus === false || !s || !turn ? zero : cross(w, v).map((c) => (push * (cl ?? magnus(turn, rho)) * c) / turn), // ½ρC_L A v², at right angles to the motion and to the spin axis
  };
}
const accel = (v, w, air, on) => {
  const f = forces(v, w, air, on);
  return [0, 1, 2].map((i) => (f.gravity[i] + f.drag[i] + f.magnus[i]) / BALL.m);
};
/** One step of the motion by the fourth-order Runge–Kutta method: the acceleration is looked at four times in each step, not once. */
export function step(p, v, w, dt, air, on) {
  const go = (a, k, h) => a.map((c, i) => c + k[i] * h),
    a1 = accel(v, w, air, on),
    v2 = go(v, a1, dt / 2),
    a2 = accel(v2, w, air, on),
    v3 = go(v, a2, dt / 2),
    a3 = accel(v3, w, air, on),
    v4 = go(v, a3, dt),
    a4 = accel(v4, w, air, on);
  return [
    p.map((c, i) => c + (dt * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i])) / 6),
    v.map((c, i) => c + (dt * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i])) / 6),
  ];
}

/** Launch velocity from speed, angle up and angle to the left, both in degrees. */
export const launch = (speed, up, left) => {
  const u = (up * Math.PI) / 180,
    l = (left * Math.PI) / 180;
  return [-speed * Math.cos(u) * Math.sin(l), speed * Math.cos(u) * Math.cos(l), speed * Math.sin(u)];
};
/** Spin vector from turns per second. side > 0 turns the ball to the left, top > 0 makes it dip, top < 0 is backspin. */
export function spin(side, top, left = 0) {
  const l = (left * Math.PI) / 180;
  return [-TURN * top * Math.cos(l), -TURN * top * Math.sin(l), TURN * side];
}

const POST = 0.12; // posts and bar are at most 12 cm wide
/**
 * Flies a kick until it crosses the goal line, hits something or comes down.
 * kick: { far, side, speed, up, left, spin, top, place, wall }. The goal's middle is at x = 0, y = 0; the ball starts `far` meters out and `side` meters right of the middle.
 * end: goal, post, bar, over, wide, wall, short, or broken if the numbers ever stop making sense.
 */
export function fly(kick, { on = {}, dt = 0.005, most = 12 } = {}) {
  const air = PLACES[kick.place ?? 'sea'],
    w = spin(kick.spin ?? 0, kick.top ?? 0, kick.left ?? 0),
    start = [kick.side ?? 0, -kick.far, BALL.r],
    v0 = launch(kick.speed, kick.up, kick.left ?? 0),
    path = [[0, ...start, ...v0]],
    wall = kick.wall ? wallOf(kick) : null,
    between = (p, q, k) => p.map((c, i) => c + k * (q[i] - c));
  let p = start,
    v = v0,
    t = 0,
    end = 'short',
    at = null;
  while (t < most) {
    const [q, u] = step(p, v, w, dt, air, on);
    if (![...q, ...u].every(Number.isFinite)) {
      end = 'broken';
      break;
    }
    if (wall) {
      const a = along(wall, p),
        b = along(wall, q);
      if (a < 0 && b >= 0) {
        const hit = between(p, q, -a / (b - a)),
          off = (hit[0] - wall.x) * wall.ax + (hit[1] - wall.y) * wall.ay;
        if (Math.abs(off) < wall.half + BALL.r && hit[2] < wall.top + BALL.r) {
          end = 'wall';
          at = hit;
        }
      }
    }
    if (!at && p[1] < 0 && q[1] >= 0) {
      at = between(p, q, -p[1] / (q[1] - p[1]));
      end = where(at);
    }
    if (!at && q[2] <= BALL.r && v[2] <= 0) {
      at = between(p, q, p[2] > BALL.r ? (p[2] - BALL.r) / (p[2] - q[2]) : 0);
      end = 'short';
    }
    if (at) {
      const k = Math.min(1, size(at.map((c, i) => c - p[i])) / Math.max(1e-9, size(q.map((c, i) => c - p[i]))));
      path.push([t + dt * k, ...at, ...between(v, u, k)]);
      break;
    }
    p = q;
    v = u;
    t += dt;
    path.push([t, ...p, ...v]);
  }
  return {
    path,
    end,
    at: at ?? path.at(-1).slice(1, 4),
    time: path.at(-1)[0],
    w,
    air,
    wall,
    top: Math.max(...path.map((q) => q[3])),
  };
}
/** Where the ball crosses the goal line. The whole ball has to fit between the posts and under the bar. */
function where([x, , z]) {
  const side = Math.abs(x),
    half = GOAL.width / 2;
  if (side < half - BALL.r && z < GOAL.height - BALL.r) return 'goal';
  if (side < half + POST + BALL.r && side >= half - BALL.r && z < GOAL.height + POST + BALL.r) return 'post';
  if (side < half && z < GOAL.height + POST + BALL.r) return 'bar';
  return z > GOAL.height ? 'over' : 'wide';
}
/** Reads a path made somewhere else, [[t, x, y, z]…], the way fly() gives its own, so tell() can describe it. Null when it neither lands nor reaches the goal line. */
export function judge(path) {
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i],
      over = p[2] < 0 && q[2] >= 0;
    if (!over && !(q[3] <= BALL.r && q[3] < p[3])) continue;
    const k = over ? -p[2] / (q[2] - p[2]) : p[3] > BALL.r ? (p[3] - BALL.r) / (p[3] - q[3]) : 0,
      at = p.map((c, j) => c + k * (q[j] - c)),
      v = [1, 2, 3].map((j) => (q[j] - p[j]) / Math.max(1e-9, q[0] - p[0]));
    return {
      end: over ? where(at.slice(1)) : 'short',
      at: at.slice(1),
      time: at[0],
      path: [...path.slice(0, i), [...at, ...v]],
    };
  }
  return null;
}
/** What happened, in words. */
export function tell(f) {
  const [x, y, z] = f.at,
    speed = size(f.path.at(-1).slice(4)),
    hand = x < 0 ? 'left' : 'right',
    time = `${f.time.toFixed(2)} seconds`,
    spot = Math.abs(x) < 0.05 ? 'in the middle' : `${Math.abs(x).toFixed(1)}\u00a0m ${hand} of the middle`;
  if (f.end === 'goal')
    return [
      'Goal',
      `It crosses the line ${spot} and ${z.toFixed(1)}\u00a0m up, after ${time}, still doing ${kmh(speed)}\u00a0km/h.`,
    ];
  if (f.end === 'post') return [`Off the ${hand} post`, `It gets there after ${time}, doing ${kmh(speed)}\u00a0km/h.`];
  if (f.end === 'bar') return ['Off the crossbar', `It gets there after ${time}, doing ${kmh(speed)}\u00a0km/h.`];
  if (f.end === 'over') {
    const past = Math.abs(x) - GOAL.width / 2;
    return [
      'Over',
      `It passes ${(z - BALL.r - GOAL.height).toFixed(1)}\u00a0m above the bar${past > 0 ? ` and ${past.toFixed(1)}\u00a0m past the ${hand} post` : ''}, after ${time}.`,
    ];
  }
  if (f.end === 'wide')
    return [
      'Wide',
      `It passes ${(Math.abs(x) - BALL.r - GOAL.width / 2).toFixed(1)}\u00a0m outside the ${hand} post, after ${time}.`,
    ];
  if (f.end === 'wall') return ['Into the wall', `It reaches the wall after ${time}, only ${z.toFixed(1)}\u00a0m up.`];
  if (f.end === 'short')
    return ['Short', `It comes down ${(-y).toFixed(1)}\u00a0m in front of the goal line, after ${time}.`];
  return ['Stopped', 'These numbers do not give a real flight.'];
}
export const kmh = (v) => Math.round(v * 3.6);
/** The wall: men side by side 9.15 m from the ball, covering the near half of the goal. */
export function wallOf({ far, side = 0, men = 4 }) {
  const post = side > 0 ? 1 : side < 0 ? -1 : 1,
    aim = [post * (GOAL.width / 4), 0],
    d = Math.hypot(aim[0] - side, far),
    ux = (aim[0] - side) / d,
    uy = far / d,
    half = men * 0.25;
  return { x: side + ux * WALL, y: -far + uy * WALL, ux, uy, ax: uy, ay: -ux, half, men, top: 1.85 };
}
const along = (w, p) => (p[0] - w.x) * w.ux + (p[1] - w.y) * w.uy;
/** How far the ball ends from where it would have gone with no spin: the bend, in meters, positive to the left. */
export function bend(kick, options = {}) {
  const a = fly({ ...kick, wall: false }, options),
    b = fly({ ...kick, wall: false, spin: 0, top: 0 }, options),
    y = Math.min(a.at[1], b.at[1]);
  return crossing(b.path, y) - crossing(a.path, y);
}
const crossing = (path, y) => {
  const i = Math.max(
      1,
      path.findIndex((q) => q[2] >= y - 1e-9),
    ),
    a = path[i - 1],
    b = path[i],
    k = b[2] === a[2] ? 1 : (y - a[2]) / (b[2] - a[2]);
  return a[1] + k * (b[1] - a[1]);
};
/** The state of a flight at any time, between two steps. */
export function during(path, t) {
  let a = 0,
    b = path.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (path[m][0] <= t) a = m;
    else b = m;
  }
  const p = path[a],
    q = path[b],
    k = Math.min(1, Math.max(0, (t - p[0]) / Math.max(1e-9, q[0] - p[0])));
  return p.map((c, i) => c + k * (q[i] - c));
}

// ---------- A sprint ----------
// Furusawa, Hill and Parkinson's law, as used by Samozino and others (2013, 2016): the push fades as the runner gets faster, m·dv/dt = F − k·v.
export const speedAt = (t, vmax, tau) => (t <= 0 ? 0 : vmax * (1 - Math.exp(-t / tau)));
export const accelAt = (t, vmax, tau) => (t < 0 ? 0 : (vmax / tau) * Math.exp(-t / tau));
export const distanceAt = (t, vmax, tau) => (t <= 0 ? 0 : vmax * (t + tau * Math.exp(-t / tau)) - vmax * tau);
/** The height of a fall that reaches the same speed: v² = 2gh. */
export const fallFrom = (v) => v ** 2 / (2 * G);
/** The best v_max, τ and starting moment for measured speeds [t, v]: τ and the start are searched, v_max follows from least squares. */
export function fitSprint(points) {
  const miss = (tau, t0) => {
    let a = 0,
      b = 0;
    for (const [t, v] of points) {
      const f = t > t0 ? 1 - Math.exp(-(t - t0) / tau) : 0;
      a += f * v;
      b += f * f;
    }
    const vmax = b ? a / b : 0;
    let s = 0;
    for (const [t, v] of points) s += (vmax * (t > t0 ? 1 - Math.exp(-(t - t0) / tau) : 0) - v) ** 2;
    return [s, vmax];
  };
  let best = [Infinity],
    from = [0.3, 4],
    when = [points[0][0] - 1.2, points[0][0] + 1.2];
  for (let pass = 0; pass < 4; pass++) {
    const [a, b] = from,
      [c, d] = when,
      da = (b - a) / 24,
      dc = (d - c) / 24;
    for (let i = 0; i <= 24; i++)
      for (let j = 0; j <= 24; j++) {
        const tau = a + i * da,
          t0 = c + j * dc,
          [s, vmax] = miss(tau, t0);
        if (s < best[0]) best = [s, vmax, tau, t0];
      }
    from = [Math.max(0.2, best[2] - 2 * da), best[2] + 2 * da];
    when = [best[3] - 2 * dc, best[3] + 2 * dc];
  }
  return { vmax: best[1], tau: best[2], t0: best[3], miss: Math.sqrt(best[0] / points.length) };
}

// ---------- Space ----------
// The same law in two dimensions (Fujimura and Sugihara, 2005): after t seconds a player can be anywhere in a circle whose middle has drifted with the speed they already had.
export const drift = (t, tau) => tau * (1 - Math.exp(-t / tau)); // seconds of the old speed that are still felt
export const reach = (t, vmax, tau) => vmax * (t - drift(t, tau)); // the circle's radius
/** Seconds until a player at p, already moving at v, can be at q. */
export function arrival(px, py, vx, vy, qx, qy, vmax, tau) {
  const dx = qx - px,
    dy = qy - py,
    open = (t) => {
      const a = drift(t, tau);
      return Math.hypot(dx - a * vx, dy - a * vy) - vmax * (t - a);
    };
  let hi = 0.5;
  while (hi < 60 && open(hi) > 0) hi *= 2;
  let lo = hi === 0.5 ? 0 : hi / 2;
  for (let i = 0; i < 14; i++) {
    const m = (lo + hi) / 2;
    if (open(m) > 0) lo = m;
    else hi = m;
  }
  return hi;
}
/**
 * Who gets to each patch of grass first. men: [{ x, y, vx, vy, side }] in meters and meters per second, side 0 or 1. The pitch is cut into nx by ny patches.
 * lead: how many seconds sooner side 0 gets there (negative when side 1 is first). first: which of the men is first.
 */
export function control(men, { vmax, tau, moving = true, long = 105, wide = 68, nx = 60, ny = 40 }) {
  const lead = new Float32Array(nx * ny),
    first = new Int8Array(nx * ny),
    fast = men.map((p) => (moving ? Math.max(vmax, Math.hypot(p.vx, p.vy)) : vmax));
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = ((i + 0.5) * long) / nx,
        y = ((j + 0.5) * wide) / ny,
        best = [Infinity, Infinity],
        who = [-1, -1];
      men.forEach((p, k) => {
        const d = Math.hypot(x - p.x, y - p.y);
        if (d / fast[k] >= best[p.side]) return;
        const t = arrival(p.x, p.y, moving ? p.vx : 0, moving ? p.vy : 0, x, y, vmax, tau);
        if (t < best[p.side]) {
          best[p.side] = t;
          who[p.side] = k;
        }
      });
      lead[j * nx + i] = best[1] - best[0];
      first[j * nx + i] = best[0] <= best[1] ? who[0] : who[1];
    }
  return { lead, first };
}
