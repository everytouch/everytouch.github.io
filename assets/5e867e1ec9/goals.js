// How a goal came about, read from the match data: the passes before it, how far out the shot was, who was near and how fast the scorer was moving.
const HOLDING = new Set([
    'Pass',
    'Carry',
    'Dribble',
    'Shot',
    'Interception',
    'Ball Recovery',
    'Clearance',
    'Ball Receipt',
  ]),
  GAP = 20; // a longer pause than this is not the same move
export const meters = (a, b) => Math.hypot((a.x - b.x) * 0.875, (a.y - b.y) * 0.85); // from the 120 by 80 drawing to a usual pitch of 105 by 68 m
/** { t, side, playerId, ownGoal, passes, players, seconds, start, from, near, speed } Anything the data does not say is null. */
export function goalStory(tr, g) {
  const side = (a) => tr.player(a.playerId).side,
    before = tr.actions.filter((a) => a.t <= g.t + 0.3 && a.t > g.t - 120),
    shot = g.ownGoal
      ? null
      : (before.findLast((a) => a.type === 'Shot' && a.playerId === g.playerId && g.t - a.t < 6) ?? null);
  const end = shot ? shot.t : g.t,
    move = [];
  let last = end;
  for (const a of before.filter((x) => x.t <= end && x !== shot && HOLDING.has(x.type)).reverse()) {
    if (side(a) !== g.side || last - a.t > GAP) break;
    if (a.type === 'Shot') break;
    move.unshift(a);
    last = a.t;
    if (a.how) break;
  }
  const passes = move.filter((a) => a.type === 'Pass' && a.success),
    goal = { x: g.side === 'home' ? 120 : 0, y: 40 },
    out = {
      ...g,
      passes: passes.length,
      players: new Set([...passes.map((a) => a.playerId), ...(shot ? [shot.playerId] : [])]).size,
      seconds: move.length ? end - move[0].t : 0,
      start: shot?.how ?? move[0]?.how ?? null,
      from: shot && shot.how !== 'penalty' ? meters(shot, goal) : null,
      near: null,
      speed: null,
    };
  if (tr.tracked && shot && !shot.how) {
    const now = tr.positionsAt(shot.t),
      me = now.find((p) => p.playerId === shot.playerId),
      others = now
        .filter((p) => {
          const q = tr.player(p.playerId);
          return q.side !== g.side && !q.goalkeeper;
        })
        .map((p) => ({ ...p, d: me ? meters(p, me) : Infinity }))
        .sort((a, b) => a.d - b.d);
    if (me?.estimated) out.from = null; // a place that was guessed is not a shot distance
    if (me && !me.estimated) {
      if (others[0] && !others[0].estimated) out.near = { playerId: others[0].playerId, d: others[0].d };
      let top = 0;
      for (let t = shot.t - 6; t <= shot.t; t++)
        if (!tr.positionOf(shot.playerId, t).estimated) top = Math.max(top, tr.speedAt(shot.playerId, t) ?? 0);
      out.speed = top || null;
    }
  }
  return out;
}
const START = {
  corner: 'From a corner',
  'free kick': 'From a free kick',
  'throw-in': 'From a throw-in',
  'goal kick': 'From a goal kick',
  'kick-off': 'Straight from kick-off',
  penalty: 'Penalty',
};
/** The move in a few words: "9 passes in 24 seconds", "From a corner". */
export function moveWords(s) {
  if (s.start === 'penalty') return START.penalty;
  const n = s.passes,
    count = n
      ? `${n} ${n === 1 ? 'pass' : 'passes'}${n > 1 && s.seconds >= 2 ? ` in ${Math.round(s.seconds)} seconds` : ''}`
      : '';
  if (s.start) return n > 1 ? `${START[s.start]}, ${count}` : START[s.start];
  return count || 'Loose ball or set piece';
}
