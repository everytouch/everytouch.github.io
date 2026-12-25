// Turns touches tagged by hand into a match. One tag is one touch: which player, where, when, and what kind.
// What happened between two touches follows from who had the next one: a teammate means a pass, the same player a run, an opponent a ball lost.
import { assemble } from './matchfile.js';

/** The kinds of touch, with the key that picks each one. */
export const TAGS = [
  ['touch', 'Touch', ''],
  ['shot', 'Shot', 's'],
  ['saved', 'Saved shot', 'd'],
  ['goal', 'Goal', 'g'],
  ['beat', 'Beat a man', 'b'],
  ['tackle', 'Tackle', 'w'],
  ['foul', 'Foul', 'f'],
  ['throwin', 'Throw-in', 't'],
  ['corner', 'Corner', 'c'],
  ['freekick', 'Free kick', 'r'],
  ['goalkick', 'Goal kick', 'k'],
  ['penalty', 'Penalty', 'p'],
  ['owngoal', 'Own goal', 'o'],
];
const RESTART = new Set(['corner', 'freekick', 'throwin', 'goalkick', 'penalty']),
  SHOT = new Set(['shot', 'saved', 'goal']),
  LONG_GAP = 20; // seconds without a tag: what happened in between is not known

/** desk: { home, away, colors, date, competition, homeRight, squad: [{ side, no, name, starts, keeper }], changes: [{ n, t, side, off, on }], tags: [{ n, t, side, no, x, y, kind }], ends: { 1: seconds } } */
export function rowsOf(desk) {
  const tags = desk.tags.map((g, i) => ({ ...g, i })).sort((a, b) => a.n - b.n || a.t - b.t || a.i - b.i),
    right = (g) => (g.side === 'home') === (desk.homeRight === (g.n % 2 === 1)),
    own = (g) => (right(g) ? [g.x, g.y] : [120 - g.x, 80 - g.y]),
    rows = [];
  tags.forEach((g, i) => {
    const next = tags[i + 1]?.n === g.n ? tags[i + 1] : null,
      before = tags[i - 1]?.n === g.n ? tags[i - 1] : null,
      [x, y] = own(g),
      row = (kind, more = {}) =>
        rows.push({ n: g.n, t: g.t, side: g.side, who: String(g.no), number: g.no, kind, x, y, ...more });
    if (g.kind === 'foul') return row('foul');
    if (g.kind === 'owngoal') return row('owngoal');
    if (SHOT.has(g.kind)) {
      const set =
        before &&
        ['penalty', 'freekick'].includes(before.kind) &&
        before.no === g.no &&
        before.side === g.side &&
        g.t - before.t < 10;
      return row('shot', {
        ok: g.kind === 'goal',
        ended: g.kind === 'saved' ? 'saved' : g.kind === 'shot' ? 'missed' : undefined,
        how: set ? before.kind : undefined,
      });
    }
    // A free kick or penalty that is shot straight away is one action, not two.
    if (
      ['penalty', 'freekick'].includes(g.kind) &&
      next &&
      SHOT.has(next.kind) &&
      next.no === g.no &&
      next.side === g.side &&
      next.t - g.t < 10
    )
      return;
    if (g.kind === 'tackle') row('tackle', { ok: true });
    if (g.kind === 'beat') row('dribble', { ok: true });
    if (
      g.kind === 'touch' &&
      before &&
      before.side !== g.side &&
      !SHOT.has(before.kind) &&
      before.kind !== 'foul' &&
      g.t - before.t < 8
    )
      row('interception');
    const how = RESTART.has(g.kind) ? g.kind : !before && Math.hypot(g.x - 60, g.y - 40) < 8 ? 'kickoff' : undefined;
    if (!next || next.t - g.t > LONG_GAP) return row('touch');
    const mine = next.side === g.side,
      [nx, ny] = own(next),
      to = mine ? { x2: nx, y2: ny } : { x2: 120 - nx, y2: 80 - ny };
    if (mine) {
      if (RESTART.has(next.kind) || next.kind === 'foul') return row('touch');
      return next.no === g.no && !how ? row('carry', to) : row('pass', { ok: true, how, ...to });
    }
    if (next.kind === 'foul') {
      row('touch');
      return row('foulwon');
    }
    if (next.kind === 'tackle') return row('carry', to);
    row('pass', { ok: false, how, ended: RESTART.has(next.kind) ? 'out' : undefined, ...to });
  });
  return rows;
}
export function matchFromTags(desk, id) {
  const squad = desk.squad.map((p) => {
    const came = desk.changes.find((c) => c.side === p.side && c.on === p.no),
      went = desk.changes.find((c) => c.side === p.side && c.off === p.no);
    return {
      side: p.side,
      who: String(p.no),
      name: p.name || `No. ${p.no}`,
      number: p.no,
      starts: p.starts,
      on: came && [came.n, came.t],
      off: went && [went.n, went.t],
      goalkeeper: Boolean(p.keeper),
    };
  });
  return assemble({ ...desk, squad, rows: rowsOf(desk), id });
}
/** A line-up typed one player a line, "7 Maria Rossi", the goalkeeper first and the first eleven starting. */
export function readSquad(text, side) {
  const out = [];
  for (const line of text.split('\n')) {
    const [, no, name] = line.match(/^\s*(\d{1,3})\s*[.,:)-]?\s*(.*?)\s*$/) ?? [];
    if (!no || out.some((p) => p.no === Number(no))) continue;
    out.push({ side, no: Number(no), name: name.slice(0, 40), starts: out.length < 11, keeper: out.length === 0 });
    if (out.length === 25) break;
  }
  return out;
}
