// Draws the Physics Lab's scenes on a canvas: the pitch from behind the ball, from the side and from above, with the ball, its path and the forces on it.
import { BALL, GOAL, WALL } from './physics.js';
import { PATCHES, SEAMS } from './ball.js';
/** One color for each force, the same in every picture and on the cards. Checked against the grass for contrast and for color blindness. */
export const FORCE = { gravity: '#ffffff', drag: '#ffa27f', magnus: '#8fccff' },
  NAMES = { gravity: 'weight', drag: 'drag', magnus: 'Magnus' };
const DARK = '#0f3d2a',
  GRASS = '#27603f',
  MOWN = '#235939',
  LINE = '#ffffff70',
  FONT = '600 12.5px Archivo, "Helvetica Neue", Arial, sans-serif',
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = (a) => {
    const s = Math.hypot(...a);
    return a.map((c) => c / s);
  },
  patches = new Path2D(PATCHES),
  seams = new Path2D(SEAMS);

/** Keeps a canvas sharp and the right size. paint(ctx, width, height) draws everything. */
export function createView(canvas, paint) {
  const ctx = canvas.getContext('2d');
  let w = 0,
    h = 0;
  const fit = () => {
    const r = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return false;
    if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
      canvas.width = Math.round(w * r);
      canvas.height = Math.round(h * r);
    }
    ctx.setTransform(r, 0, 0, r, 0, 0);
    return true;
  };
  const draw = () => {
    if (!fit()) return;
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    paint(ctx, w, h);
  };
  new ResizeObserver(draw).observe(canvas);
  return { draw };
}

/** A camera at `from`, looking at `to`. at(p) gives [x, y, pixels per meter there]; null when the point is behind the camera. */
function camera(from, to, zoom, w, h, level) {
  const f = unit(to.map((c, i) => c - from[i])),
    r = unit([f[1], -f[0], 0]),
    u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]],
    F = zoom * w,
    NEAR = 0.6;
  const local = (p) => {
      const d = p.map((c, i) => c - from[i]);
      return [dot(d, r), dot(d, u), dot(d, f)];
    },
    flat = ([a, b, c]) => [w / 2 + (F * a) / c, h * level - (F * b) / c, F / c],
    cut = (a, b) => {
      const k = (NEAR - a[2]) / (b[2] - a[2]);
      return a.map((c, i) => c + k * (b[i] - c));
    };
  return {
    at(p) {
      const l = local(p);
      return l[2] < NEAR ? null : flat(l);
    },
    arrow: (v) => [dot(v, r), -dot(v, u)],
    line(ctx, points) {
      ctx.beginPath();
      for (let i = 1; i < points.length; i++) {
        let a = local(points[i - 1]),
          b = local(points[i]);
        if (a[2] < NEAR && b[2] < NEAR) continue;
        if (a[2] < NEAR) a = cut(a, b);
        else if (b[2] < NEAR) b = cut(b, a);
        const p = flat(a),
          q = flat(b);
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(q[0], q[1]);
      }
      ctx.stroke();
    },
    fill(ctx, points) {
      const l = points.map(local),
        kept = [];
      l.forEach((a, i) => {
        const b = l[(i + 1) % l.length];
        if (a[2] >= NEAR) kept.push(a);
        if (a[2] >= NEAR !== b[2] >= NEAR) kept.push(cut(a, b));
      });
      if (kept.length < 3) return;
      ctx.beginPath();
      kept.map(flat).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fill();
    },
  };
}

function ballAt(ctx, x, y, r, turn = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r, r);
  ctx.fillStyle = '#0b2419';
  ctx.beginPath();
  ctx.arc(0, 0, 1.16, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, 7);
  ctx.fill();
  ctx.rotate(turn);
  ctx.fillStyle = '#13211b';
  ctx.fill(patches);
  if (r > 9) {
    ctx.strokeStyle = '#13211b';
    ctx.lineWidth = 0.05;
    ctx.stroke(seams);
  }
  ctx.restore();
}
/** An arrow with a dark edge, so it reads on grass and on the white path. dx, dy in pixels. */
function arrow(ctx, x, y, dx, dy, color, label, taken, low) {
  const long = Math.hypot(dx, dy);
  if (long < 3) return;
  const ux = dx / long,
    uy = dy / long,
    head = Math.min(11, long * 0.6),
    ex = x + dx,
    ey = y + dy;
  for (const [c, wide] of [['#0b2419', 3]]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = 3 + wide;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(ex - ux * head, ey - uy * head);
    ctx.stroke();
  }
  const tip = () => {
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(ex - ux * head - uy * head * 0.55, ey - uy * head + ux * head * 0.55);
    ctx.lineTo(ex - ux * head + uy * head * 0.55, ey - uy * head - ux * head * 0.55);
    ctx.closePath();
  };
  tip();
  ctx.strokeStyle = '#0b2419';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(ex - ux * head, ey - uy * head);
  ctx.stroke();
  tip();
  ctx.fillStyle = color;
  ctx.fill();
  if (!label || long < 17) return;
  ctx.font = FONT;
  const wide = ctx.measureText(label).width;
  let lx = ex + ux * 8 + (ux < -0.3 ? -wide : ux > 0.3 ? 0 : -wide / 2),
    ly = ey + uy * 13 + 4;
  const w = ctx.canvas.clientWidth;
  lx = Math.max(6, Math.min(w - wide - 6, lx));
  if (low && ly > low) {
    ly = low;
    lx = ex + 12;
  }
  /* never over the scale on the ground */ ly = Math.max(14, Math.min(ctx.canvas.clientHeight - 6, ly));
  lx = Math.min(w - wide - 6, lx);
  while (taken?.some(([a, b, c]) => Math.abs(b - ly) < 14 && a < lx + wide && lx < a + c)) ly += uy < 0 ? -14 : 14;
  taken?.push([lx, ly, wide]);
  words(ctx, label, lx, ly);
}
export function words(ctx, text, x, y, align = 'left', soft = false) {
  ctx.font = FONT;
  ctx.textAlign = align;
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#0b2419cc';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = soft ? '#dbe8e0' : '#fff';
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}
/** All the arrows at the ball. list: { gravity: [x, y, z] in newtons, … }. flat(v) turns a direction into screen pixels. */
function arrows(ctx, x, y, list, flat, scale, named, low) {
  const taken = [];
  for (const k of ['gravity', 'drag', 'magnus']) {
    const v = list?.[k];
    if (!v || !(Math.hypot(...v) > 0.02)) continue;
    const [dx, dy] = flat(v);
    arrow(ctx, x, y, dx * scale, dy * scale, FORCE[k], named ? NAMES[k] : '', taken, low);
  }
}
const trail = (ctx, points, color, width, dash = []) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.stroke();
  ctx.setLineDash([]);
};

const BOX = [
    [
      [-20.16, 0],
      [-20.16, -16.5],
      [20.16, -16.5],
      [20.16, 0],
    ],
    [
      [-9.16, 0],
      [-9.16, -5.5],
      [9.16, -5.5],
      [9.16, 0],
    ],
    [
      [-38, 0],
      [38, 0],
    ],
  ],
  SPOT = Array.from({ length: 25 }, (_, i) => {
    const a = -Math.PI / 2 + (i / 12 - 1) * 0.925;
    return [9.15 * Math.cos(a), -11 + 9.15 * Math.sin(a)];
  }),
  HALF = GOAL.width / 2 + 0.06,
  BAR = GOAL.height + 0.06;
/** scene: { kick, path: [[t, x, y, z, …]], ghost: the same without air, now: [t, x, y, z, …], turn, forces, wall, shown: index of the last point already flown, named } */
export function behind(ctx, w, h, s) {
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, w, h);
  const { far, side } = s.kick,
    long = Math.hypot(far, side),
    back = [side + (side / long) * 6.2, -far - (far / long) * 6.2, 2.5],
    cam = camera(back, [0, 0, 1.15], Math.min(1.5, 0.5 + far / 32) * (w < 480 ? 1.12 : 1), w, h, 0.4),
    g = (x, y, z = 0) => [x, y, z];
  ctx.fillStyle = '#1b4a34';
  cam.fill(ctx, [g(-900, 5), g(900, 5), g(900, 900), g(-900, 900)]);
  for (let y = -66, i = 0; y < 5; y += 5.5, i++) {
    ctx.fillStyle = i % 2 ? GRASS : MOWN;
    const b = Math.min(5, y + 5.55);
    cam.fill(ctx, [g(-200, y), g(200, y), g(200, b), g(-200, b)]);
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  for (const l of BOX)
    cam.line(
      ctx,
      l.map(([x, y]) => g(x, y)),
    );
  cam.line(
    ctx,
    SPOT.map(([x, y]) => g(x, y)),
  );
  const spot = cam.at(g(0, -11));
  if (spot) {
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.ellipse(spot[0], spot[1], 0.13 * spot[2], 0.05 * spot[2], 0, 0, 7);
    ctx.fill();
  }
  // The goal: net first, then the frame.
  ctx.strokeStyle = '#ffffff3d';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 12; i++) {
    const x = -HALF + (i / 12) * HALF * 2;
    cam.line(ctx, [g(x, 0, BAR), g(x, 0.9, BAR), g(x, 2, 0)]);
  }
  for (let i = 0; i <= 5; i++) {
    const k = i / 5,
      y = 0.9 + 1.1 * k,
      z = BAR * (1 - k);
    cam.line(ctx, [g(-HALF, 0, z), g(-HALF, y, z), g(HALF, y, z), g(HALF, 0, z)]);
  }
  const post = cam.at(g(0, 0, 1));
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = Math.max(2.4, 0.12 * post[2]);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  cam.line(ctx, [g(-HALF, 0, 0), g(-HALF, 0, BAR + 0.05)]);
  cam.line(ctx, [g(HALF, 0, 0), g(HALF, 0, BAR + 0.05)]);
  cam.line(ctx, [g(-HALF, 0, BAR), g(HALF, 0, BAR)]);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const seen = (list) => list.map((p) => cam.at([p[1], p[2], p[3]])).filter(Boolean),
    ballFar = s.now[2] > (s.wall?.y ?? 0),
    ball = () => {
      const under = cam.at(g(s.now[1], s.now[2], 0)),
        at = cam.at([s.now[1], s.now[2], s.now[3]]);
      if (!at) return;
      const r = Math.max(5.5, BALL.r * at[2]);
      if (under) {
        ctx.fillStyle = '#0b241980';
        ctx.beginPath();
        ctx.ellipse(under[0], under[1], r * 1.05, r * 0.36, 0, 0, 7);
        ctx.fill();
      }
      ballAt(ctx, at[0], at[1], r, s.turn ?? 0);
      return at;
    },
    men = () => {
      if (s.wall) wallMen(ctx, cam, s.wall);
    };
  const drawn = () => {
    if (s.ghost) {
      ctx.globalAlpha = 0.75;
      trail(ctx, seen(s.ghost), '#fff', 1.6, [2, 6]);
      ctx.globalAlpha = 1;
    }
    trail(ctx, seen(s.path), '#ffffff59', 2.2);
    const past = seen(s.path.slice(0, s.shown + 1));
    if (past.length > 1) {
      trail(ctx, past, '#0b2419', 5.4);
      trail(ctx, past, '#fff', 3.2);
    }
  };
  if (ballFar) {
    drawn();
    ball();
    men();
  } else {
    men();
    drawn();
    ball();
  }
  const at = cam.at([s.now[1], s.now[2], s.now[3]]);
  if (at && s.forces) arrows(ctx, at[0], at[1], s.forces, cam.arrow, w < 480 ? 11 : 14.5, s.named);
}
/** One man of the wall, 1.85 m tall, in meters from the middle of the feet. */
const MAN = [
  [-0.12, 0.03],
  [-0.04, 0.03],
  [-0.02, 0.8],
  [0.02, 0.8],
  [0.04, 0.03],
  [0.12, 0.03],
  [0.15, 0.92],
  [0.19, 1.42],
  [0.06, 1.5],
  [-0.06, 1.5],
  [-0.19, 1.42],
  [-0.15, 0.92],
];
function wallMen(ctx, cam, wall) {
  for (let i = 0; i < wall.men; i++) {
    const k = (i - (wall.men - 1) / 2) * 0.5,
      foot = cam.at([wall.x + wall.ax * k, wall.y + wall.ay * k, 0]);
    if (!foot) continue;
    const [px, py, m] = foot,
      figure = (color, edge) => {
        ctx.fillStyle = ctx.strokeStyle = color;
        ctx.lineWidth = (0.07 + edge * 2) * m;
        ctx.beginPath();
        MAN.forEach(([x, z], n) => (n ? ctx.lineTo(px + x * m, py - z * m) : ctx.moveTo(px + x * m, py - z * m)));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py - 1.71 * m, (0.12 + edge) * m, 0, 7);
        ctx.fill();
      };
    ctx.fillStyle = '#0b241959';
    ctx.beginPath();
    ctx.ellipse(px, py, 0.3 * m, 0.08 * m, 0, 0, 7);
    ctx.fill();
    figure('#0f3d2a', 0.028);
    figure('#c3d1c9', 0);
  }
}

/** The flat views. The ball travels to the right in the side view and up the page in the view from above. */
export function fromSide(ctx, w, h, s) {
  const top = Math.max(3, ...s.path.map((p) => p[3]), ...(s.ghost ?? []).map((p) => Math.min(p[3], 9))) + 0.5,
    from = -s.kick.far - 1.6,
    to = 3,
    m = Math.min(w / (to - from), (h - 16) / top),
    X = (y) => (y - from) * m + (w - (to - from) * m) / 2,
    Y = (z) => h - 12 - z * m;
  ctx.fillStyle = DARK;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = GRASS;
  ctx.fillRect(0, Y(0), w, 12);
  ctx.strokeStyle = '#ffffff3d';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const k = i / 4;
    trail(
      ctx,
      [
        [X(0), Y(BAR * (1 - k))],
        [X(0.9 + 1.1 * k), Y(BAR * (1 - k))],
      ],
      '#ffffff3d',
      1,
    );
  }
  trail(
    ctx,
    [
      [X(0), Y(BAR)],
      [X(0.9), Y(BAR)],
      [X(2), Y(0)],
    ],
    '#ffffff80',
    1.2,
  );
  trail(
    ctx,
    [
      [X(0), Y(0)],
      [X(0), Y(BAR)],
    ],
    '#fff',
    3,
  );
  if (s.wall) {
    ctx.fillStyle = '#b9c8bf';
    ctx.beginPath();
    ctx.roundRect(X(s.wall.y) - 3, Y(s.wall.top), 6, s.wall.top * m, 2.5);
    ctx.fill();
  }
  flat(
    ctx,
    s,
    (p) => [X(p[2]), Y(p[3])],
    ([, y, z]) => [y, -z],
    w,
  );
}
export function fromAbove(ctx, w, h, s) {
  const xs = [...s.path.map((p) => p[1]), ...(s.ghost ?? []).map((p) => p[1]), -4.4, 4.4, s.kick.side],
    left = Math.min(...xs) - 1,
    right = Math.max(...xs) + 1,
    low = -s.kick.far - 1.8,
    high = 5.4,
    m = Math.min(w / (right - left), h / (high - low)),
    X = (x) => w / 2 + (x - (left + right) / 2) * m,
    Y = (y) => h - (y - low) * m - (h - (high - low) * m) / 2;
  ctx.fillStyle = MOWN;
  ctx.fillRect(0, 0, w, h);
  for (let y = -66, i = 0; y < 12; y += 5.5, i++)
    if (i % 2) {
      ctx.fillStyle = GRASS;
      ctx.fillRect(0, Y(y + 5.5), w, 5.5 * m);
    }
  for (const l of [...BOX, SPOT])
    trail(
      ctx,
      l.map(([x, y]) => [X(x), Y(y)]),
      LINE,
      1.3,
    );
  ctx.fillStyle = '#ffffff26';
  ctx.fillRect(X(-HALF), Y(2), HALF * 2 * m, 2 * m);
  trail(
    ctx,
    [
      [X(-HALF), Y(0)],
      [X(-HALF), Y(2)],
      [X(HALF), Y(2)],
      [X(HALF), Y(0)],
    ],
    '#ffffff80',
    1.2,
  );
  trail(
    ctx,
    [
      [X(-HALF), Y(0)],
      [X(HALF), Y(0)],
    ],
    '#fff',
    3,
  );
  if (s.wall) {
    ctx.strokeStyle = '#b9c8bf';
    ctx.lineWidth = Math.max(4, 0.34 * m);
    const { x, y, ax, ay, half } = s.wall;
    ctx.beginPath();
    ctx.moveTo(X(x - ax * (half - 0.17)), Y(y - ay * (half - 0.17)));
    ctx.lineTo(X(x + ax * (half - 0.17)), Y(y + ay * (half - 0.17)));
    ctx.stroke();
  }
  flat(
    ctx,
    s,
    (p) => [X(p[1]), Y(p[2])],
    ([x, y]) => [x, -y],
    w,
  );
}
function flat(ctx, s, to, dir, w) {
  if (s.ghost) {
    ctx.globalAlpha = 0.75;
    trail(ctx, s.ghost.map(to), '#fff', 1.4, [2, 5]);
    ctx.globalAlpha = 1;
  }
  trail(ctx, s.path.map(to), '#ffffff59', 2);
  const past = s.path.slice(0, s.shown + 1).map(to);
  if (past.length > 1) trail(ctx, past, '#fff', 2.4);
  const [x, y] = to(s.now);
  if (s.forces) arrows(ctx, x, y, s.forces, dir, w < 260 ? 8 : 9, s.named);
  ballAt(ctx, x, y, 5, s.turn ?? 0);
}

/** Pixels for each meter, and how tall the two pictures of a real kick have to be to hold all of it. Both share one scale. */
export function room(s, w) {
  const small = w < 480,
    dots = [...s.seen, ...s.model.map((p) => p.slice(1))],
    span = (k) => {
      const v = dots.map((p) => p[k]);
      return [Math.min(...v), Math.max(...v)];
    },
    [left, right] = span(0),
    far = span(1)[1] * 1.16 + 4.5,
    top = span(2)[1],
    [tall, wide] = small ? [230, 230] : [300, 340];
  const m = Math.min(w / far, (tall - 50) / top, (wide - 60) / (right - left || 1));
  return {
    m,
    high: Math.max(small ? 150 : 200, Math.ceil(top * m + 50)),
    wide: Math.max(small ? 110 : 140, Math.ceil((right - left) * m + 60)),
  };
}
/** A real kick, with the way it went along the bottom. kind 'side' has height going up, 'above' has the ball's left going up. Both share one scale, so they line up.
 *  scene: { seen: [[x, y, z]] measured, shown: how many dots so far, model and plain: [[t, x, y, z, …]], now: [x, y, z], forces } */
export function along(ctx, w, h, s, kind) {
  const from = -2.5,
    { m } = room(s, w),
    X = (y) => (y - from) * m,
    side = kind === 'side',
    mid = side
      ? 0
      : (() => {
          const xs = [...s.seen, ...s.model.map((p) => p.slice(1))].map((p) => p[0]);
          return (Math.min(...xs) + Math.max(...xs)) / 2;
        })(),
    to = side ? (p) => [X(p[1]), h - 22 - p[2] * m] : (p) => [X(p[1]), h / 2 + 8 + (p[0] - mid) * m],
    row = (p) => p.slice(1);
  ctx.fillStyle = side ? DARK : MOWN;
  ctx.fillRect(0, 0, w, h);
  if (side) {
    ctx.fillStyle = GRASS;
    ctx.fillRect(0, h - 22, w, 22);
  }
  for (let d = 0; X(d) < w; d += 10) {
    if (!side && (d / 10) % 2) {
      ctx.fillStyle = GRASS;
      ctx.fillRect(X(d), 0, 10 * m, h);
    }
    if (side) {
      trail(
        ctx,
        [
          [X(d), 0],
          [X(d), h - 22],
        ],
        '#ffffff14',
        1,
      );
      words(ctx, d ? `${d}\u00a0m` : '0', X(d), h - 6, 'center', true);
    }
  }
  if (side)
    for (let z = 5; z * m < h - 34; z += 5) {
      trail(
        ctx,
        [
          [0, h - 22 - z * m],
          [w, h - 22 - z * m],
        ],
        '#ffffff14',
        1,
      );
      words(ctx, `${z}\u00a0m high`, w - 8, h - 26 - z * m, 'right', true);
    }
  else trail(ctx, [to([0, 0, 0]), to([0, w / m, 0])], '#ffffff33', 1, [1, 5]);
  ctx.globalAlpha = 0.75;
  trail(ctx, s.plain.map(row).map(to), '#fff', 1.5, [2, 6]);
  ctx.globalAlpha = 1;
  trail(ctx, s.model.map(row).map(to), '#ffd83d', 2.4);
  s.seen.forEach((p, i) => {
    const [x, y] = to(p);
    ctx.fillStyle = i <= s.shown ? '#fff' : '#ffffff70';
    ctx.beginPath();
    ctx.arc(x, y, w < 480 ? 1.5 : 2.1, 0, 7);
    ctx.fill();
  });
  const [x, y] = to(s.now);
  arrows(
    ctx,
    x,
    y,
    s.forces,
    side ? ([, a, b]) => [a, -b] : ([a, b]) => [b, a],
    w < 480 ? 7 : 11,
    true,
    side ? h - 28 : 0,
  );
  ballAt(ctx, x, y, w < 480 ? 5 : 6.5, s.turn ?? 0);
}
