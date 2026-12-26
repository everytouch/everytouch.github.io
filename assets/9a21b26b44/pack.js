// Finishes a match from any source and packs it into the small file the pages load. The open-data converters and the match desk both use it.
import { STATS } from './statlist.js';
import { shortNameOf } from './statsbomb.js';

const GOAL = [120, 40],
  toGoal = (x, y) => Math.hypot(GOAL[0] - x, GOAL[1] - y),
  inBox = (x, y) => x >= 102 && y >= 18 && y <= 62;
const ON_BALL = new Set([
    'Pass',
    'Ball Receipt',
    'Carry',
    'Dribble',
    'Shot',
    'Clearance',
    'Interception',
    'Ball Recovery',
    'Touch',
  ]),
  RELEASES = new Set(['Pass', 'Shot', 'Clearance']);
export const HOW = { corner: 1, freekick: 2, throwin: 3, goalkick: 4, kickoff: 5, penalty: 6 },
  ENDED = { blocked: 1, missed: 2, post: 3, saved: 4, out: 5, offside: 6, collects: 7, punches: 8, sweeps: 9 };
export const round = (n, d = 1) => Number(n.toFixed(d)),
  clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
/** "L. Messi" is "Messi" on a shirt; "Xabi Prieto" stays whole unless it is long. */
export const shirtName = (name) => {
  const cut = name.replace(/^(\p{Lu}[\p{L}]?\.[\s-]?)+/u, '');
  return cut !== name ? cut : name.length > 13 ? shortNameOf(name) : name;
};

/** Some of the tracker's stats, in its own order, with a clearer name where a source counts something differently. */
export const statsFor = (keys, words = {}) =>
  STATS.filter((s) => keys.includes(s.key))
    .map(({ key, label, group, help, decimals = 0 }) => ({ key, label, group, help, decimals, ...words[key] }))
    .concat(
      Object.entries(words)
        .filter(([k]) => !STATS.some((s) => s.key === k))
        .map(([key, w]) => ({ key, decimals: 0, ...w })),
    );
/** Passing stats that depend only on where a pass went. */
export function passStats(a) {
  const s = { passes_attempted: 1 };
  if (!a.success) return s;
  s.passes = 1;
  if (a.x2 !== undefined) {
    if (toGoal(a.x2, a.y2) <= 0.75 * toGoal(a.x, a.y)) s.progressive_passes = 1;
    if (!inBox(a.x, a.y) && inBox(a.x2, a.y2)) s.passes_into_box = 1;
  }
  return s;
}

/** Finishes and packs a match. actions: { t, p (index in players), type, x, y, x2, y2, duration, success, how, ended, header, stats }, in the acting team's direction of play. */
export function pack({ match, stats, players, goals, actions, ...rest }) {
  actions.sort((a, b) => a.t - b.t);
  let on = null;
  for (const a of actions) {
    if (!ON_BALL.has(a.type)) continue;
    if (on !== a.p && a.type !== 'Ball Receipt') {
      (a.stats ??= {}).touches = 1;
      on = a.p;
    }
    if (RELEASES.has(a.type)) on = null;
  }
  const types = [...new Set(actions.map((a) => a.type))],
    bit = (s) => stats.reduce((m, k, i) => (s?.[k.key] !== undefined ? m | (1 << i) : m), 0),
    trim = (r) => {
      while (r.length && r.at(-1) == null) r.pop();
      return r.map((v) => v ?? null);
    };
  return {
    match,
    stats,
    players,
    goals,
    types,
    actions: actions.map((a) =>
      trim([
        round(a.t, 2),
        a.p,
        types.indexOf(a.type),
        round(a.x),
        round(a.y),
        players[a.p].goalkeeper ? 0 : bit(a.stats),
        a.x2 === undefined ? null : round(a.x2),
        a.x2 === undefined ? null : round(a.y2),
        a.x2 === undefined ? null : round(a.duration ?? 0, 2),
        a.success === undefined ? null : Number(a.success),
        a.stats?.xg,
        (HOW[a.how] ?? 0) + (a.header ? 8 : 0) + 16 * (ENDED[a.ended] ?? 0) || null,
      ]),
    ),
    sightings: [],
    ...rest,
  };
}
