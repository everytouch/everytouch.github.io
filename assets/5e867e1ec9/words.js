// Puts the match into words: one short line for each thing that happens, and the list of key moments.
// Everything here is read from the match data. Nothing is guessed.
import { whose } from './clubs.js';
const KNOWN = (tr) => tr.stats.some((s) => s.key === 'xg'); // not every source says how good a chance was
export const BIG = 0.2; // a big chance: a shot like it is a goal at least 1 time in 5
const FAR = 35,
  RUN = 12; // yards

const capital = (s) => s[0].toUpperCase() + s.slice(1); // "Ter Stegen collects the ball"

/** Every line in order: { t, playerId, text, rank }. Rank 4 is a goal, 3 a shot, 2 worth pausing on, 1 ordinary play. */
export function matchLines(tr) {
  const { actions, data } = tr,
    out = [],
    name = (id) => tr.player(id).shortName,
    side = (a) => tr.player(a.playerId).side;
  const say = (a, text, rank = 1) => out.push({ t: a.t, playerId: a.playerId, text: capital(text), rank });
  actions.forEach((a, i) => {
    const who = name(a.playerId),
      other = (type) => {
        const near = actions
          .slice(Math.max(0, i - 4), i + 5)
          .find((b) => b.type === type && side(b) !== side(a) && Math.abs(b.t - a.t) < 0.6);
        return near && name(near.playerId);
      };
    if (a.type === 'Pass') say(a, passLine(a, who, a.to && name(a.to)));
    else if (a.type === 'Shot') say(a, shotLine(tr, a), a.success ? 4 : 3);
    else if (a.type === 'Carry') {
      if (Math.hypot(a.x2 - a.x, a.y2 - a.y) >= RUN) say(a, `${who} runs with the ball`);
    } else if (a.type === 'Dribble') {
      const past = other('Dribbled Past');
      say(a, past ? `${who} goes past ${past}` : `${who} tries to go past a defender`);
    } else if (a.type === 'Duel') {
      if (a.stats?.tackles_won) say(a, `${who} wins a ${data.match.open ? 'duel' : 'tackle'}`);
    } else if (a.type === 'Interception') {
      if (a.stats?.interceptions) say(a, `${who} cuts out the pass`);
    } else if (a.type === 'Ball Recovery') {
      if (a.stats?.recoveries) say(a, `${who} picks up the loose ball`);
    } else if (a.type === 'Clearance') say(a, `${who} clears`);
    else if (a.type === 'Miscontrol') say(a, `${who} loses control`);
    else if (a.type === 'Foul Committed') {
      const on = other('Foul Won');
      say(a, on ? `${who} fouls ${on}` : `${who} gives away a foul`, 2);
    } else if (a.type === 'Goal Keeper' && a.ended === 'collects') say(a, `${who} collects the ball`);
    else if (a.type === 'Goal Keeper' && a.ended === 'punches') say(a, `${who} punches it away`);
  });
  for (const g of data.goals)
    if (g.ownGoal)
      out.push({
        t: g.t,
        playerId: g.playerId,
        text: g.playerId ? `Own goal by ${name(g.playerId)}` : 'Own goal',
        rank: 4,
      });
  // Substitutions: someone comes on at the moment a teammate goes off.
  const gone = new Set();
  for (const p of data.players)
    for (const [on] of p.spells)
      if (on > 0) {
        const off = data.players.find(
          (q) => q !== p && q.side === p.side && !gone.has(q.id) && q.spells.some(([, end]) => end === on),
        );
        if (off) {
          gone.add(off.id);
          out.push({ t: on, playerId: p.id, text: capital(`${p.shortName} comes on for ${off.shortName}`), rank: 2 });
        }
      }
  return out.sort((a, b) => a.t - b.t || a.rank - b.rank);
}

function passLine(a, who, to) {
  const set = { corner: 'corner', 'free kick': 'free kick', 'goal kick': 'goal kick' }[a.how];
  if (a.how === 'kick-off') return `${who} kicks off`;
  if (a.ended === 'offside') return `${who} passes, but it is offside`;
  if (a.how === 'throw-in') return to ? `${who} throws it to ${to}` : `${who} takes the throw-in`;
  if (set) return to ? `${whose(who)} ${set} finds ${to}` : `${who} takes the ${set}`;
  if (a.ended === 'out') return `${whose(who)} pass goes out`;
  if (!a.success) return `${whose(who)} pass goes astray`;
  if (!to) return `${who} passes`;
  if (a.stats?.passes_into_box) return `${who} finds ${to} in the box`;
  if (a.header) return `${who} heads it to ${to}`;
  return Math.hypot(a.x2 - a.x, a.y2 - a.y) >= FAR ? `${who} goes long to ${to}` : `${who} passes to ${to}`;
}

/** One line for a shot. Also used in the list of key moments. */
export const shotLine = (tr, a) => capital(shotWords(tr, a));
function shotWords(tr, a) {
  const who = tr.player(a.playerId).shortName,
    i = tr.actions.indexOf(a),
    near = (list, test) => list.find((b) => test(b) && Math.abs(b.t - a.t) < 8);
  if (a.success) {
    const from = near(tr.actions.slice(Math.max(0, i - 14), i).reverse(), (b) => b.stats?.assists),
      maker = from
        ? `, from ${whose(tr.player(from.playerId).shortName)} ${from.how === 'corner' || from.how === 'free kick' ? from.how : 'pass'}`
        : '';
    return a.how === 'penalty'
      ? `${who} scores the penalty`
      : a.how === 'free kick'
        ? `${who} scores from a free kick`
        : `${who} ${a.header ? 'heads it in' : 'scores'}${maker}`;
  }
  const shoots =
    a.how === 'penalty'
      ? 'takes the penalty'
      : a.how === 'free kick'
        ? 'shoots from a free kick'
        : a.header
          ? 'heads at goal'
          : 'shoots';
  if (a.ended === 'saved') {
    const keeper = near(
      tr.actions.slice(i, i + 6),
      (b) => b.type === 'Goal Keeper' && tr.player(b.playerId).side !== tr.player(a.playerId).side,
    );
    return `${who} ${shoots}, ${keeper ? `${tr.player(keeper.playerId).shortName} saves` : 'saved'}`;
  }
  return a.ended === 'post'
    ? `${who} hits the woodwork`
    : a.ended === 'blocked'
      ? `${who} ${shoots}, blocked`
      : a.ended === 'missed'
        ? `${who} ${shoots} and misses`
        : `${who} ${shoots}`;
}

/** Goals, big chances and other shots, in order: { t, side, playerId, kind: 'goal' | 'big' | 'shot', text, xg, score }. */
export function keyMoments(tr) {
  const shots = tr.actions
    .filter((a) => a.type === 'Shot')
    .map((a) => ({
      t: a.t,
      side: tr.player(a.playerId).side,
      playerId: a.playerId,
      kind: a.success ? 'goal' : (KNOWN(tr) ? (a.stats?.xg ?? 0) >= BIG : a.ended === 'saved') ? 'big' : 'shot',
      text: shotLine(tr, a),
      xg: a.stats?.xg ?? 0,
    }));
  const own = tr.data.goals
    .filter((g) => g.ownGoal)
    .map((g) => ({
      t: g.t,
      side: g.side,
      playerId: g.playerId,
      kind: 'goal',
      text: g.playerId ? `Own goal by ${tr.player(g.playerId).shortName}` : 'Own goal',
      xg: null,
    }));
  return [...shots, ...own]
    .sort((a, b) => a.t - b.t)
    .map((m) => {
      const s = tr.scoreAt(m.t);
      return m.kind === 'goal' ? { ...m, score: `${s.home} – ${s.away}` } : m;
    });
}

/** Which line to show at time t. `was` is the last time shown: of everything since, the most important wins, then the latest. */
export function pickLine(lines, t, was = t, least = 1) {
  const from = t >= was && t - was < 30 ? was : t - 5;
  let best = null;
  for (const l of lines) {
    if (l.t > t) break;
    if (l.t > from && l.rank >= least && (!best || l.rank >= best.rank)) best = l;
  }
  return best;
}
