// Finds a ball in the pictures of a film and follows it. The page hands over pixels; nothing here knows about video, the page or the network.
// A picture is compared with the same scene without the ball. What changed, has the size of the ball and keeps moving like a thrown thing is the ball.

/** The scene without anything that moves: the middle value of every pixel over an odd number of pictures (RGBA, all the same size). */
export function middle(frames) {
  const n = frames.length,
    half = n >> 1,
    size = frames[0].length,
    out = new Uint8ClampedArray(size),
    v = new Uint8Array(n);
  for (let i = 0; i < size; i++) {
    if ((i & 3) === 3) {
      out[i] = 255;
      continue;
    }
    for (let k = 0; k < n; k++) {
      const c = frames[k][i];
      let j = k;
      while (j > 0 && v[j - 1] > c) {
        v[j] = v[j - 1];
        j--;
      }
      v[j] = c;
    }
    out[i] = v[half];
  }
  return out;
}
const QUIET = 14, // a change this small is the camera's own noise
  LOUD = 44; // and one this large is certainly something else
/**
 * A phone brightens and darkens its picture while it films. Gives what red, green and blue have to be multiplied by to match the empty scene again.
 * Both are RGBA of the same size; a small copy of the picture will do. The middle value is used, so a person or a ball in the way does not count.
 */
export function light(picture, scene) {
  const step = 4 * Math.max(1, Math.floor(scene.length / 4 / 2500)); // a few thousand places are enough
  return [0, 1, 2].map((c) => {
    const all = [];
    for (let i = c; i < scene.length; i += step)
      if (picture[i] > 12 && picture[i] < 245 && scene[i] < 245) all.push(scene[i] / picture[i]);
    if (all.length < 40) return 1;
    all.sort((a, b) => a - b);
    return Math.max(0.5, Math.min(2, all[all.length >> 1]));
  });
}
/** How much each pixel of a patch differs from the empty scene, from 0 to 1. patch: RGBA, w wide, with its corner at x, y of a scene W wide. lit: from light(). */
export function change(patch, w, h, scene, W, x, y, lit = [1, 1, 1]) {
  const out = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const a = (j * w + i) * 4,
        b = ((y + j) * W + x + i) * 4,
        d = Math.max(
          Math.abs(patch[a] * lit[0] - scene[b]),
          Math.abs(patch[a + 1] * lit[1] - scene[b + 1]),
          Math.abs(patch[a + 2] * lit[2] - scene[b + 2]),
        );
      out[j * w + i] = Math.min(1, Math.max(0, (d - QUIET) / (LOUD - QUIET)));
    }
  return out;
}
/** The share of a picture that changed. A phone that was held in the hand changes nearly everywhere. */
export function restless(picture, scene, lit = [1, 1, 1]) {
  let n = 0,
    all = 0;
  for (let i = 0; i < scene.length; i += 4 * 7) {
    all++;
    if (
      Math.abs(picture[i] * lit[0] - scene[i]) +
        Math.abs(picture[i + 1] * lit[1] - scene[i + 1]) +
        Math.abs(picture[i + 2] * lit[2] - scene[i + 2]) >
      60
    )
      n++;
  }
  return n / all;
}
/** Round things of radius r in a map of changes: full inside, empty just outside. Gives the best few, [x, y, how good from 0 to 1], in the map's own pixels. */
export function rounds(map, w, h, r, most = 6) {
  const s = Math.max(1, r / 4.5), // a large ball is looked at in larger steps
    inner = [],
    outer = [],
    reach = Math.ceil((r * 1.75) / s);
  for (let j = -reach; j <= reach; j++)
    for (let i = -reach; i <= reach; i++) {
      const d = Math.hypot(i, j) * s;
      if (d <= r * 0.8) inner.push([i, j]);
      else if (d >= r * 1.3 && d <= r * 1.75) outer.push([i, j]);
    }
  const nx = Math.floor(w / s),
    ny = Math.floor(h / s),
    at = (i, j) => {
      const x = Math.round(i * s),
        y = Math.round(j * s);
      return x < 0 || y < 0 || x >= w || y >= h ? 0 : map[y * w + x];
    },
    small = new Float32Array(nx * ny),
    got = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) small[j * nx + i] = at(i, j);
  const sum = (list, i, j) => {
    let t = 0;
    for (const [a, b] of list) {
      const x = i + a,
        y = j + b;
      if (x >= 0 && y >= 0 && x < nx && y < ny) t += small[y * nx + x];
    }
    return t / list.length;
  };
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++)
      if (small[j * nx + i] > 0.2) got[j * nx + i] = sum(inner, i, j) - 0.75 * sum(outer, i, j);
  const list = [],
    apart = (r * 0.9) / s;
  for (let k = 0; k < most; k++) {
    let best = 0.22,
      b = -1;
    for (let i = 0; i < got.length; i++)
      if (got[i] > best) {
        best = got[i];
        b = i;
      }
    if (b < 0) break;
    const x = b % nx,
      y = (b - x) / nx;
    list.push([x * s, y * s, Math.min(1, best)]);
    for (let j = Math.max(0, Math.floor(y - apart)); j <= Math.min(ny - 1, y + apart); j++)
      for (let i = Math.max(0, Math.floor(x - apart)); i <= Math.min(nx - 1, x + apart); i++) got[j * nx + i] = 0;
  }
  return list;
}
/** The middle of what changed around x, y, to a fraction of a pixel. */
export function centre(map, w, h, x, y, R) {
  for (let round = 0; round < 5; round++) {
    let sx = 0,
      sy = 0,
      s = 0;
    for (let j = Math.max(0, Math.ceil(y - R)); j <= Math.min(h - 1, y + R); j++)
      for (let i = Math.max(0, Math.ceil(x - R)); i <= Math.min(w - 1, x + R); i++) {
        if ((i - x) ** 2 + (j - y) ** 2 > R * R) continue;
        const c = map[j * w + i];
        sx += c * i;
        sy += c * j;
        s += c;
      }
    if (!s) break;
    const nx = sx / s,
      ny = sy / s,
      moved = Math.hypot(nx - x, ny - y);
    x = nx;
    y = ny;
    if (moved < 0.02) break;
  }
  return [x, y];
}
/** Where a thing that moved through these places, [picture, x, y], will be in picture k, judging by the last few of them. */
export function next(list, k, few = 9) {
  const l = list.slice(-few),
    n = l.length,
    [k0] = l[n - 1];
  if (n === 1) return [l[0][1], l[0][2]];
  const curve = n >= 6,
    S = Array(5).fill(0),
    T = [
      [0, 0, 0],
      [0, 0, 0],
    ];
  for (const [a, x, y] of l) {
    const t = a - k0;
    for (let i = 0; i < 5; i++) S[i] += t ** i;
    for (let i = 0; i < 3; i++) {
      T[0][i] += x * t ** i;
      T[1][i] += y * t ** i;
    }
  }
  const t = k - k0;
  return T.map((b) => {
    if (!curve) {
      const d = S[0] * S[2] - S[1] * S[1],
        slope = (S[0] * b[1] - S[1] * b[0]) / d;
      return (b[0] - slope * S[1]) / S[0] + slope * t;
    }
    const m = [
      [S[0], S[1], S[2], b[0]],
      [S[1], S[2], S[3], b[1]],
      [S[2], S[3], S[4], b[2]],
    ];
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        if (j !== i) {
          const f = m[j][i] / m[i][i];
          for (let c = i; c < 4; c++) m[j][c] -= f * m[i][c];
        }
    return m[0][3] / m[0][0] + (m[1][3] / m[1][1]) * t + (m[2][3] / m[2][2]) * t * t;
  });
}
/**
 * Follows a ball from one click. r: its radius in pixels; reach: the farthest it can move between two pictures; wait: how many pictures it may stay hidden;
 * still: over how many pictures something that hardly moves is given up; W, H: the size of the picture.
 * step(k, look) takes one picture after another; look(x, y, w, h) gives the map of changes of a part of it. Several guesses are kept until one is clearly the ball.
 */
export function follow({ x, y, k, r, reach, wait, still, W, H }) {
  let all = [{ list: [[k, x, y]], score: 0, lost: 0 }],
    over = false;
  const KEEP = 8,
    SURE = 12, // from this many places on, it is known how the ball flies, and it cannot suddenly turn or brake
    few = Math.max(9, Math.min(20, Math.round(still / 3)));
  return {
    get over() {
      return over;
    },
    get points() {
      return all[0].list;
    },
    step(k, look) {
      const grown = [];
      for (const g of all) {
        const [px, py] = next(g.list, k, few),
          n = g.list.length,
          sure = n >= SURE,
          last = g.list[n - 1],
          pace = n > 1 ? Math.hypot(px - last[1], py - last[2]) / (k - last[0]) : 0,
          R =
            n === 1
              ? reach + r
              : (sure ? Math.max(3, 0.6 * r) : 1.6 * r) +
                (n < 6 ? 0.5 : 0.12) * pace +
                (sure ? 0.08 : 0.4) * r * g.lost,
          edge = R + 2 * r + 0.5 * pace,
          x0 = Math.max(0, Math.floor(px - edge)),
          y0 = Math.max(0, Math.floor(py - edge)),
          x1 = Math.min(W, Math.ceil(px + edge)),
          y1 = Math.min(H, Math.ceil(py + edge));
        if (px < -r || py < -r || px > W + r || py > H + r || x1 - x0 < 3 || y1 - y0 < 3) {
          grown.push({ ...g, lost: wait + 1 });
          continue;
        }
        const w = x1 - x0,
          h = y1 - y0,
          map = look(x0, y0, w, h);
        for (const [cx, cy, good] of rounds(map, w, h, r)) {
          if (sure && good < 0.35) continue; // a part of something larger
          const [fx, fy] = centre(map, w, h, cx, cy, Math.min(4 * r, 1.25 * r + 0.5 * pace)),
            X = x0 + fx,
            Y = y0 + fy,
            far = Math.hypot(X - px, Y - py);
          if (far > R || X < r * 0.7 || Y < r * 0.7 || X > W - r * 0.7 || Y > H - r * 0.7) continue;
          const list = [...g.list, [k, X, Y]],
            back = list.find((p) => p[0] >= k - still);
          if (k - list[0][0] >= still && Math.hypot(X - back[1], Y - back[2]) < 0.4 * r) continue;
          grown.push({ list, score: g.score + good - (n === 1 ? 0 : 0.6 * (far / R) ** 2), lost: 0 });
        }
        grown.push({ ...g, score: g.score - 0.15, lost: g.lost + 1 });
      }
      grown.sort((a, b) => b.score - a.score);
      const kept = [];
      for (const g of grown) {
        if (kept.length === KEEP) break;
        const p = g.list.at(-1);
        if (
          kept.some(
            (o) =>
              o.list.at(-1)[0] === p[0] &&
              Math.hypot(o.list.at(-1)[1] - p[1], o.list.at(-1)[2] - p[2]) < 0.3 * r &&
              o.lost === g.lost,
          )
        )
          continue;
        kept.push(g);
      }
      all = kept;
      over = all[0].lost > wait;
    },
  };
}
/** Only the free flight: stops where the path breaks for good, at a bounce, a catch or a wrong turn. A ball that was half hidden for a moment comes back to its path. */
export function flight(list, r) {
  const AHEAD = 3,
    LATER = 14;
  for (let i = 8; i + AHEAD < list.length; i++) {
    const before = list.slice(0, i + 1),
      off = (j) => {
        const p = list[i + j],
          [x, y] = next(before, p[0], 20);
        return Math.hypot(p[1] - x, p[2] - y) > Math.max(2.5, 0.35 * r * Math.min(j, 4));
      };
    if (off(1) && off(2) && off(3) && off(Math.min(LATER, list.length - 1 - i))) return before;
  }
  return list;
}
