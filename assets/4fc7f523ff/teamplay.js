// Reads a followed game: where everybody is at a moment, where the play is, and where our goalkeeper stands. Used by the page and by its builder.
// Places are in metres from the centre spot: x to the right as filmed, y away from the camera.
export function openGame(g) {
  const L = g.length / 2,
    W = g.width / 2,
    n = g.times.length,
    BIN = 40,
    bins = Array.from({ length: Math.ceil(n / BIN) + 1 }, () => []);
  g.tracks.forEach((t, i) => {
    const last = t.f + t.p.length / 2 - 1;
    t.last = last;
    for (let b = Math.floor(t.f / BIN); b <= Math.floor(last / BIN); b++) bins[b].push(i);
  });
  /** The picture at a second of the film, as a number that may fall between two. */
  const index = (t) => {
    let a = 0,
      b = n - 1;
    const c = t * 100;
    if (c <= g.times[0]) return 0;
    if (c >= g.times[b]) return b;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (g.times[m] <= c) a = m;
      else b = m;
    }
    return a + (c - g.times[a]) / (g.times[b] - g.times[a]);
  };
  /** Everybody at a picture: [{ i, k, x, y }]. */
  const at = (q) => {
    const a = Math.floor(q),
      out = [];
    for (const i of bins[Math.floor(a / BIN)] ?? []) {
      const t = g.tracks[i];
      if (a < t.f || a > t.last) continue;
      const j = (a - t.f) * 2,
        k = a < t.last ? q - a : 0,
        x = t.p[j] + (k ? (t.p[j + 2] - t.p[j]) * k : 0),
        y = t.p[j + 1] + (k ? (t.p[j + 3] - t.p[j + 1]) * k : 0);
      out.push({ i, k: t.k, x: x / 10, y: y / 10 });
    }
    return out;
  };
  const half = (t) => g.halves.findIndex((h) => t >= h.start && t <= h.end),
    middle = (l) => {
      const s = [...l].sort((a, b) => a - b);
      return s.length ? s[s.length >> 1] : 0;
    };
  /** How far along the pitch the play is, from the way the camera looks and the players in the picture. Null when the camera is lost. */
  const playAt = (i) => {
    const v = g.view[i];
    if (!v) return null;
    const who = at(i).filter((p) => p.k !== 'ref');
    if (who.length < 4) return null;
    const depth = middle(who.map((p) => p.y)) - g.camera[1],
      look = g.camera[0] + Math.tan(((v[0] + v[1]) / 20) * (Math.PI / 180)) * depth;
    return Math.max(-L, Math.min(L, (Math.max(-L, Math.min(L, look)) + middle(who.map((p) => p.x))) / 2));
  };
  /** How much of both halves has a map: the share of pictures in which the camera was found. */
  const covered = () => {
    let all = 0,
      found = 0;
    g.times.forEach((t, i) => {
      if (half(t / 100) < 0) return;
      all++;
      if (g.view[i]) found++;
    });
    return all ? found / all : 0;
  };
  /** The first second from t on that has a map, or t itself when there is none. */
  const seenFrom = (t) => {
    const i = g.times.findIndex((c, k) => c >= t * 100 && g.view[k]);
    return i < 0 ? t : g.times[i] / 100;
  };
  /** 1 when we attack to the right as filmed, -1 when to the left. */
  const way = (h) => (g.halves[h].left === 'us' ? 1 : -1);
  /** The play every few seconds of both halves: [{ t, h, x }], x from -1 on our goal line to 1 on theirs. */
  const play = (every = 1) => {
    const out = [];
    g.halves.forEach((h, k) => {
      for (let t = h.start; t < h.end; t += every) {
        const x = playAt(Math.round(index(t)));
        if (x !== null) out.push({ t, h: k, x: (x * way(k)) / L });
      }
    });
    return out;
  };
  /** Where our goalkeeper stood, by where the play was: [{ part, seconds, off }], off in metres from the goal line. */
  const keeper = (only = null) => {
    const parts = [
        ['in our third', -1, -1 / 3],
        ['in the middle third', -1 / 3, 1 / 3],
        ['in their third', 1 / 3, 1.01],
      ],
      spots = [];
    g.halves.forEach((h, k) => {
      if (only && !only.includes(k)) return;
      for (let t = h.start; t < h.end; t += 1) {
        const i = Math.round(index(t)),
          me = at(i).filter((p) => p.k === 'keeper');
        if (me.length !== 1) continue;
        const x = playAt(i);
        if (x === null) continue;
        const off = me[0].x * way(k) + L;
        // Our goalkeeper is in our half. Anybody else in that color is a mistake.
        if (off < L) spots.push({ t, x: (x * way(k)) / L, off, y: me[0].y * way(k) });
      }
    });
    return {
      spots,
      parts: parts.map(([part, a, b]) => {
        const l = spots.filter((s) => s.x >= a && s.x < b).map((s) => s.off);
        return { part, seconds: l.length, off: l.length ? l.reduce((p, q) => p + q, 0) / l.length : null };
      }),
    };
  };
  /** Long stretches of play at one end: [{ from, to, h, end }], end -1 for our third and 1 for theirs. Longest first. */
  const spells = (least = 20) => {
    const out = [],
      every = play(1);
    g.halves.forEach((_, h) => {
      const l = every.filter((p) => p.h === h),
        even = l.map((p, i) => {
          const near = l.slice(Math.max(0, i - 3), i + 4);
          return near.reduce((t, q) => t + q.x, 0) / near.length;
        });
      let open = null;
      const shut = () => {
        if (open && open.to - open.from >= least) out.push(open);
        open = null;
      };
      l.forEach((p, i) => {
        const end = even[i] < -1 / 3 ? -1 : even[i] > 1 / 3 ? 1 : 0;
        // A second or three outside, or not seen, does not end it.
        if (open && (p.t - open.to > 4 || end === -open.end)) shut();
        if (!end) return;
        if (open) open.to = p.t;
        else open = { from: p.t, to: p.t, h, end };
      });
      shut();
    });
    return out.sort((a, b) => b.to - b.from - (a.to - a.from));
  };
  /** How our ten stood, by where the play was, from moments with at least eight of them in the picture. Metres.
      line: from our goal line to our last defender. long: from there to our furthest player. wide: from side to side.
      gap: from our goalkeeper to our last defender. */
  const shape = (side = 'us') => {
    const parts = [
        ['in our third', -1, -1 / 3],
        ['in the middle third', -1 / 3, 1 / 3],
        ['in their third', 1 / 3, 1.01],
      ].map(([part, a, b]) => ({ part, a, b, line: [], long: [], wide: [], gap: [] })),
      last = (l) => (l.length ? middle(l) : null);
    g.halves.forEach((h, k) => {
      for (let t = h.start; t < h.end; t += 2) {
        const i = Math.round(index(t)),
          x = playAt(i),
          all = at(i),
          ten = all.filter((p) => p.k === side);
        if (x === null || ten.length < 8 || ten.length > 11) continue;
        const own = side === 'us' ? way(k) : -way(k),
          p = parts.find((q) => (x * way(k)) / L >= q.a && (x * way(k)) / L < q.b),
          xs = ten.map((q) => q.x * own + L).sort((a, b) => a - b),
          ys = ten.map((q) => q.y).sort((a, b) => a - b),
          me = all.filter((q) => q.k === 'keeper');
        if (!p) continue;
        p.line.push(xs[0]);
        p.long.push(xs.at(-1) - xs[0]);
        p.wide.push(ys.at(-1) - ys[0]);
        if (side === 'us' && me.length === 1 && me[0].x * own < 0) p.gap.push(xs[0] - (me[0].x * own + L));
      }
    });
    return parts.map((p) => ({
      part: p.part,
      seconds: p.line.length * 2,
      line: last(p.line),
      long: last(p.long),
      wide: last(p.wide),
      gap: p.gap.length >= 20 ? last(p.gap) : null,
    }));
  };
  return { ...g, L, W, index, at, half, way, covered, seenFrom, playAt, play, keeper, spells, shape };
}
/** A place in metres on the site's 120 by 80 pitch. */
export const onPitch = (g, x, y, turn = 1) => [60 + (x * turn * 120) / g.length, 40 - (y * turn * 80) / g.width];
/** The minute of the match at a second of the film, or null outside both halves. Stoppage time stays with its half. */
export function minuteAt(halves, t) {
  const h = halves.findIndex((q) => t >= q.start - 5 && t <= q.end + 5);
  if (h < 0) return null;
  const m = Math.floor(Math.max(0, t - halves[h].start) / 60);
  return m >= 45 ? `${45 * (h + 1)}+${m - 44}` : String(45 * h + m + 1);
}
