// Cutting a match into clips: which moments, where each one starts and ends, and where that is in somebody's film.

/** What can be cut. [label, seconds before, seconds after] */
export const CUTS = {
  goals: ['Goals', 14, 6],
  shots: ['Shots', 9, 4],
  big: ['Big chances', 12, 5],
  box: ['Into the box', 7, 6],
  third: ['Into the last third', 6, 7],
  high: ['Balls won high', 4, 10],
  breaks: ['Quick breaks', 3, 15],
  corners: ['Corners', 3, 10],
  touches: ['Every touch', 3, 3],
};
export const LENGTHS = { short: 0.6, normal: 1, long: 1.7 };

/** Every moment of a measured match, in order: { what, side, t, id, with, note }. `with` is the player who gave the last pass. */
export function momentsOf(data, m) {
  const out = m.moments.map((x) => ({ ...x }));
  for (const s of m.shots) {
    const one = { side: s.side, t: s.t, id: s.playerId, with: s.from, xg: s.xg };
    out.push({ ...one, what: 'shots', goal: s.goal, note: s.goal ? 'goal' : '' });
    if (s.goal) out.push({ ...one, what: 'goals' });
    if (s.xg >= 0.3) out.push({ ...one, what: 'big', goal: s.goal, note: s.goal ? 'goal' : 'no goal' });
  }
  // A goal with no shot in the data, such as an own goal, still belongs in the film.
  for (const g of data.goals)
    if (!out.some((x) => x.what === 'goals' && x.side === g.side && Math.abs(x.t - g.t) < 3))
      out.push({ what: 'goals', side: g.side, t: g.t, id: null, note: 'own goal' });
  // A player's touches: those close together are one spell, so the film does not jump back and forth.
  const side = new Map(data.players.map((p) => [p.id, p.side])),
    last = new Map();
  for (const a of data.actions) {
    const was = last.get(a.playerId);
    if (was && a.t - was.until < 6) {
      was.until = a.t;
      was.n++;
    } else {
      const now = { what: 'touches', side: side.get(a.playerId), t: a.t, until: a.t, id: a.playerId, n: 1 };
      last.set(a.playerId, now);
      out.push(now);
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/** The clips somebody asked for. */
export function clipsOf(moments, { what = 'shots', side = '', player = '', length = 'normal' } = {}) {
  const [, before, after] = CUTS[what],
    k = LENGTHS[length] ?? 1;
  return moments
    .filter((x) => x.what === what && (!side || x.side === side) && (!player || x.id === player || x.with === player))
    .map((x) => ({ ...x, from: x.t - before * k, to: (x.until ?? x.t) + after * k }));
}

export const periodOf = (t, periods) => periods.findLast((p) => t >= p.start) ?? periods[0];
/** Where a moment is in the film, in seconds. kick: { half: second of the film at which it kicks off }. Null when that half has no kick-off yet. */
export function inFilm(t, periods, kick, about = t) {
  const p = periodOf(about, periods);
  return kick[p.n] === undefined ? null : Math.max(0, kick[p.n] + t - p.start);
}
/** "1:02:33", "62:33" or "3753" in seconds. Undefined when it is not a time. */
export function secondsFrom(text) {
  const parts = String(text).trim().split(':');
  if (parts.length > 3 || !parts.every((p) => /^\d{1,5}$/.test(p)) || parts.slice(1).some((p) => Number(p) > 59))
    return undefined;
  return parts.reduce((t, p) => t * 60 + Number(p), 0);
}
export const stamp = (s) => {
  const n = Math.floor(s),
    two = (v) => String(v).padStart(2, '0');
  return n >= 3600
    ? `${Math.floor(n / 3600)}:${two(Math.floor((n % 3600) / 60))}:${two(n % 60)}`
    : `${Math.floor(n / 60)}:${two(n % 60)}`;
};

// Characters XML does not allow at all are dropped, the rest are written as text.
const xml = (v) =>
  String(v)
    // biome-ignore lint: the point is to find control characters
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The edit list that video analysis programs read: one row a team and kind, one instance a clip. rows: [{ code, start, end, labels: [[group, text]], color: '#rrggbb' }] */
export function toEditList(rows) {
  const codes = [...new Map(rows.map((r) => [r.code, r.color]))],
    part = (hex, i) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) * 257; // sixteen bits a color
  return `<?xml version="1.0" encoding="UTF-8"?>
<file>
<ALL_INSTANCES>
${rows
  .map(
    (r, i) =>
      `<instance><ID>${i + 1}</ID><start>${r.start.toFixed(2)}</start><end>${r.end.toFixed(2)}</end><code>${xml(r.code)}</code>${r.labels
        .filter(([, t]) => t !== '' && t !== null && t !== undefined)
        .map(([g, t]) => `<label><group>${xml(g)}</group><text>${xml(t)}</text></label>`)
        .join('')}</instance>`,
  )
  .join('\n')}
</ALL_INSTANCES>
<ROWS>
${codes.map(([code, c]) => `<row><code>${xml(code)}</code><R>${part(c, 0)}</R><G>${part(c, 1)}</G><B>${part(c, 2)}</B></row>`).join('\n')}
</ROWS>
</file>
`;
}
