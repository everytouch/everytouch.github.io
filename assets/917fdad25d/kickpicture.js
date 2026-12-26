// Draws the picture of one kick that can be shared: its path, its numbers and the address to measure your own. The window around it is kickcard.js.
import { day } from './views.js';
import { BALL } from './physics.js';
import { model } from './kickfit.js';
import { spinOf } from './kicklog.js';
export const SHAPES = { post: [1080, 1350], story: [1080, 1920] };
const INK = '#edf2f7',
  SOFT = '#a3b3c2',
  PAGE = '#0f1722',
  GREEN = '#0f6b45',
  LINE = '#ffd83d',
  NIGHT = '#0f3d2a',
  GRASS = '#27603f',
  EDGE = 60, // clear space left and right
  nb = '\u00a0',
  near = (n, d = 0) => n.toFixed(d),
  most = (v, d) => near(Math.max(v, 10 ** -d), d); // never "± 0"

/** The words on the picture. pros: the slow, middle and fast quarter of the professionals' long kicks in m/s, and how many there were. */
export function wordsOf(k, pros) {
  const { is } = k,
    foot = k.drawn ? 'Example film, drawn by a computer' : 'Measured from a phone film';
  if (k.kind === 'throw' && is.g)
    return {
      big: near(is.g[0], 2),
      small: [`± ${most(is.g[1], 2)}${nb}m/s²`, 'gravity, from a throw'],
      line: 'The textbook says 9.8.',
      facts: [
        ['Speed', `${near(is.speed[0] * 3.6)}${nb}km/h`],
        ...(is.up ? [['Angle', `${near(is.up[0])}°`]] : []),
        ['In the picture', `${near(k.time, 2)}${nb}s`],
      ],
      foot,
    };
  const spin = spinOf(k),
    way = spin?.top ? 'Topspin' : 'Backspin';
  return {
    big: near(is.speed[0] * 3.6),
    small: [`± ${most(is.speed[1] * 3.6, 0)}${nb}km/h`, `${near(is.speed[0] * 2.23694)}${nb}mph`],
    line: pros
      ? `Green: half of ${pros.n} long kicks in professional games, ${near(pros.speed[0] * 3.6)} to ${near(pros.speed[2] * 3.6)}${nb}km/h`
      : '',
    scale: pros ? { me: is.speed[0] * 3.6, band: [pros.speed[0] * 3.6, pros.speed[2] * 3.6] } : null,
    facts: [
      ...(spin
        ? [
            [
              spin.turns ? way : 'Spin',
              spin.tape
                ? `${near(spin.turns, 1)}${nb}turns/s`
                : spin.turns
                  ? `About ${near(spin.turns)}${nb}turns/s`
                  : 'Close to none',
            ],
          ]
        : []),
      ...(is.far ? [['Would carry', `About ${near(is.far[0])}${nb}m`]] : []),
      ...(is.up ? [['Angle', `${near(is.up[0])}°`]] : []),
    ],
    foot,
    credit: pros ? 'Professional kicks: Bassek and others, 2025, CC BY 4.0' : '',
  };
}
/** The part of a film to show: as much as fits the shape, moved so the whole path is in it. Reaches past the film when the path needs it. [x, y, width, height] in the film's pixels. */
export function part(path, W, H, shape) {
  const xs = path.map((p) => p[0]),
    ys = path.map((p) => p[1]),
    [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)],
    need = Math.max((b - a) * 1.16, (d - c) * 1.3 * shape),
    w = Math.max(Math.min(W, H * shape), need),
    h = w / shape,
    put = (mid, size, all) => (size >= all ? (all - size) / 2 : Math.max(0, Math.min(all - size, mid - size / 2)));
  return [put((a + b) / 2, w, W), put((c + d) / 2, h, H), w, h];
}
/** The whole flight from its first dot down to the grass, in meters: the part the film saw, and the rest. */
export function flightOf(k) {
  if (!k.q) return { seen: k.dots.map(([, x, y]) => [x - (k.dots[0]?.[1] ?? 0), y]), rest: [] };
  const all = Array.from({ length: 401 }, (_, i) => i * 0.02),
    at = model(k.q, all),
    seen = [],
    rest = [];
  for (let i = 0; i < all.length; i++) {
    const p = [at[i * 3 + 1] - k.q[1], at[i * 3 + 2]];
    if (i && p[1] < BALL.r) {
      // The last step ends on the grass, not under it.
      const o = [at[i * 3 - 2] - k.q[1], at[i * 3 - 1]],
        f = (o[1] - BALL.r) / (o[1] - p[1] || 1);
      (all[i] <= k.time ? seen : rest).push([o[0] + (p[0] - o[0]) * f, BALL.r]);
      break;
    }
    (all[i] <= k.time ? seen : rest).push(p);
  }
  return { seen, rest: rest.length ? [seen.at(-1), ...rest].filter(Boolean) : [] };
}

/* ---------- Drawing ---------- */
let mark = null;
const logo = () =>
  (mark ??= new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null);
    i.src = new URL('img/icon.svg', import.meta.url).href;
  }));
const font = (c, size, weight = 600) => {
    c.font = `${weight} ${size}px Archivo, 'Helvetica Neue', Arial, sans-serif`;
  },
  put = (c, s, x, y, color = INK, align = 'left') => {
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y);
  },
  /** Makes the letters smaller until the words fit, and cuts them only when that is not enough. */
  fitted = (c, s, size, least, wide, weight) => {
    for (; size > least; size -= 2) {
      font(c, size, weight);
      if (c.measureText(s).width <= wide) return s;
    }
    font(c, least, weight);
    if (c.measureText(s).width <= wide) return s;
    const l = [...s];
    while (l.length > 1 && c.measureText(`${l.join('')}…`).width > wide) l.pop();
    return `${l.join('').trimEnd()}…`;
  },
  trace = (c, l) => {
    c.beginPath();
    l.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  };
function path(c, seen, rest, dots) {
  c.lineCap = c.lineJoin = 'round';
  if (rest.length > 1) {
    trace(c, rest);
    c.setLineDash([2, 15]);
    c.strokeStyle = '#ffffffd0';
    c.lineWidth = 5;
    c.stroke();
    c.setLineDash([]);
  }
  trace(c, seen);
  c.strokeStyle = '#0a1018a0';
  c.lineWidth = 13;
  c.stroke();
  c.strokeStyle = LINE;
  c.lineWidth = 8;
  c.stroke();
  let last = null;
  for (const [x, y] of dots) {
    if (last && Math.hypot(x - last[0], y - last[1]) < 34) continue;
    last = [x, y];
    c.beginPath();
    c.arc(x, y, 5.5, 0, 7);
    c.fillStyle = '#fff';
    c.fill();
    c.strokeStyle = '#0a1018a0';
    c.lineWidth = 2;
    c.stroke();
  }
}
/** The kick from the side, to scale, with a mark on the grass every few meters. */
function drawn(c, k, y0, h, W) {
  const { seen, rest } = flightOf(k),
    all = [...seen, ...rest];
  c.fillStyle = NIGHT;
  c.fillRect(0, y0, W, h);
  const floor = y0 + h - 92;
  c.fillStyle = GRASS;
  c.fillRect(0, floor, W, 92);
  if (all.length < 2) return;
  const far = Math.max(...all.map((p) => p[0]), 1),
    top = Math.max(...all.map((p) => p[1]), 1),
    m = Math.min((W - 2 * EDGE) / far, (h - 92 - 70) / top),
    left = (W - far * m) / 2,
    to = ([x, y]) => [left + x * m, floor - y * m],
    every = [1, 2, 5, 10, 20, 50].find((s) => far / s <= 6) ?? 100;
  font(c, 26, 550);
  for (let x = 0; x <= far + 0.001; x += every) {
    c.fillStyle = '#ffffff90';
    c.fillRect(left + x * m - 1.5, floor, 3, 14);
    put(c, x ? `${x}${nb}m` : '0', left + x * m, floor + 48, INK, 'center');
  }
  const n = Math.max(1, Math.round(seen.length / 14));
  path(c, seen.map(to), rest.map(to), seen.filter((_, i) => i % n === 0).map(to));
}
/** The picture of the film that is open, with the path on it. */
function filmed(c, film, y0, h, W) {
  const [x, y, w] = part(film.path, film.W, film.H, W / h),
    s = W / w,
    to = ([a, b]) => [(a - x) * s, y0 + (b - y) * s];
  c.save();
  c.beginPath();
  c.rect(0, y0, W, h);
  c.clip();
  c.fillStyle = '#0a1018';
  c.fillRect(0, y0, W, h);
  c.imageSmoothingQuality = 'high';
  c.drawImage(film.picture, -x * s, y0 - y * s, film.W * s, film.H * s);
  path(c, film.path.map(to), [], film.dots.map(to));
  c.restore();
}
/** Paints the whole picture. film: { picture, path, dots, W, H } or null for a drawing. */
export async function paint(canvas, k, { shape = 'post', film = null, pros = null } = {}) {
  const [W, H] = SHAPES[shape],
    words = wordsOf(k, pros),
    [icon] = await Promise.all([
      logo(),
      ...[800, 700, 600].map((w) => document.fonts?.load(`${w} 40px Archivo`).catch(() => {})),
    ]);
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d'),
    tall = shape === 'story',
    // The apps that show stories put their own buttons over the top and the bottom, so nothing is written there.
    top = tall ? 230 : 0,
    end = tall ? H - 300 : H;
  c.fillStyle = PAGE;
  c.fillRect(0, 0, W, H);
  // The name.
  const head = top + 178;
  c.fillStyle = GREEN;
  c.fillRect(0, 0, W, head);
  put(c, fitted(c, k.name, 68, 40, W - 2 * EDGE, 800), EDGE, top + 88);
  font(c, 32, 550);
  put(
    c,
    k.drawn ? 'An example' : day(k.when, { day: 'numeric', month: 'long', year: 'numeric' }),
    EDGE,
    top + 140,
    '#d9ebe2',
  );
  // The kick.
  const low = end - 566,
    scene = low - head;
  if (film) filmed(c, film, head, scene, W);
  else drawn(c, k, head, scene, W);
  c.fillStyle = LINE;
  c.fillRect(0, head - 6, W, 6);
  // The number.
  let y = low + 152;
  font(c, 168, 800);
  put(c, words.big, EDGE - 6, y);
  const x = EDGE + c.measureText(words.big).width + 22;
  font(c, 46, 700);
  put(c, words.small[0], x, y - 66);
  font(c, 40, 550);
  put(c, words.small[1], x, y - 10, SOFT);
  // Next to the professionals.
  y += 62;
  if (words.scale) {
    const { me, band } = words.scale,
      lo = Math.min(40, Math.floor(me / 10) * 10),
      hi = Math.max(130, Math.ceil(me / 10) * 10),
      X = (v) => EDGE + ((v - lo) / (hi - lo)) * (W - 2 * EDGE);
    c.fillStyle = '#2a3848';
    c.fillRect(EDGE, y - 5, W - 2 * EDGE, 10);
    c.fillStyle = '#4fd39a';
    c.fillRect(X(band[0]), y - 5, X(band[1]) - X(band[0]), 10);
    c.beginPath();
    c.arc(X(me), y, 17, 0, 7);
    c.fillStyle = LINE;
    c.fill();
    c.strokeStyle = PAGE;
    c.lineWidth = 6;
    c.stroke();
    y += 54;
  } else y -= 6;
  font(c, 30, 550);
  put(c, fitted(c, words.line, 30, 24, W - 2 * EDGE, 550), EDGE, y, SOFT);
  // The other numbers.
  const facts = end - 200;
  c.fillStyle = '#2a3848';
  c.fillRect(EDGE, facts - 74, W - 2 * EDGE, 2);
  // Each gets the width it needs, and the space that is left is shared.
  let size = 44;
  const widths = () =>
      words.facts.map(([a, b]) => {
        font(c, 28, 550);
        const name = c.measureText(a).width;
        font(c, size, 750);
        return Math.max(name, c.measureText(b).width);
      }),
    room = (l) => (W - 2 * EDGE - l.reduce((s, v) => s + v, 0)) / Math.max(1, l.length - 1);
  while (size > 26 && room(widths()) < 56) size -= 2;
  const each = widths(),
    gap = Math.min(150, room(each));
  let at = EDGE;
  words.facts.forEach(([a, b], i) => {
    font(c, 28, 550);
    put(c, a, at, facts - 28, SOFT);
    font(c, size, 750);
    put(c, b, at, facts + 20);
    at += each[i] + gap;
  });
  // Where it comes from.
  const foot = end - 122;
  c.fillStyle = '#0a1018';
  c.fillRect(0, foot, W, H - foot);
  const line = foot + (words.credit ? 54 : 74);
  if (icon) c.drawImage(icon, EDGE, foot + 28, 66, 66);
  font(c, 36, 700);
  put(c, 'everytouch.github.io/kick', EDGE + 86, line);
  font(c, 24, 550);
  put(c, words.foot, W - EDGE, line, SOFT, 'right');
  font(c, 22, 500);
  if (words.credit) put(c, words.credit, EDGE + 86, foot + 91, SOFT);
  return words;
}
