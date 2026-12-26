// The danger map: for every place on the pitch, how often an attack with the ball there ends in a goal.
// engine/danger.mjs counts it from the open games. This file reads it, for the build and for the browser.
// Places are in the attacking team's own direction: 0 to 120 towards the goal they attack, 0 to 80 across.

const CONTROL = new Set(['Pass', 'Shot', 'Dribble', 'Carry']); // actions by a player in charge of the ball
export const REAL = 0.05; // a dangerous attack gets to a place where at least 1 in 20 ends in a goal
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

/** Opens web/data/danger.json: { across, along, zones, corner, penalty }. Zones cover one half of the width, because left and right count the same. */
export function openDanger({ across, along, zones, corner, penalty }) {
  const half = across / 2,
    zone = (i, j) => zones[(j < half ? j : across - 1 - j) * along + i] / 1e4;
  /** The chance at one place, blended between the middles of the four nearest zones so that it changes smoothly. */
  const at = (x, y) => {
    const u = clamp((x / 120) * along - 0.5, 0, along - 1),
      v = clamp((y / 80) * across - 0.5, 0, across - 1),
      i = Math.min(along - 2, Math.floor(u)),
      j = Math.min(across - 2, Math.floor(v)),
      a = u - i,
      b = v - j;
    return (
      (1 - b) * ((1 - a) * zone(i, j) + a * zone(i + 1, j)) + b * ((1 - a) * zone(i, j + 1) + a * zone(i + 1, j + 1))
    );
  };
  return {
    at,
    zone,
    along,
    across,
    of: (a) => (a.how === 'penalty' ? penalty : a.how === 'corner' ? corner : at(a.x, a.y)),
  };
}

/**
 * Splits a match into attacks. One attack lasts while one team is in charge of the ball, within one half.
 * [{ side, from, to, acts, best, peak, shot, goal }] where best is the highest danger it reached and peak the action that reached it.
 */
export function findAttacks(data, danger) {
  const sides = new Map(data.players.map((p) => [p.id, p.side])),
    halfOf = (t) => data.match.periods.findIndex((p) => t < p.end),
    acts = data.actions.filter((a) => CONTROL.has(a.type)),
    out = [];
  for (const a of acts) {
    const side = sides.get(a.playerId);
    let now = out.at(-1);
    if (!now || now.side !== side || halfOf(now.to) !== halfOf(a.t)) {
      now = { side, from: a.t, to: a.t, acts: [], best: 0, peak: a, shot: null, goal: null };
      out.push(now);
    }
    const value = danger.of(a);
    now.acts.push(a);
    now.to = a.t;
    if (value > now.best) {
      now.best = value;
      now.peak = a;
    }
    if (a.type === 'Shot') now.shot = a;
  }
  for (const g of data.goals) {
    const mine = out.findLast((k) => k.side === g.side && k.from <= g.t + 0.01);
    if (mine && g.t <= mine.to + 8) mine.goal = g;
  }
  return out;
}

/** Danger in each minute for both teams, for the shape under the pitch: [{ t, home, away }]. An attack counts in the minute it was closest to scoring. */
export function waves(attacks, duration, width = 60) {
  const bars = Array.from({ length: Math.ceil(duration / width) }, (_, i) => ({ t: i * width, home: 0, away: 0 }));
  for (const k of attacks) bars[Math.min(bars.length - 1, Math.floor(k.peak.t / width))][k.side] += k.best;
  return bars;
}

/** Both teams' dangerous attacks up to time t. */
export const dangerousAt = (attacks, t = Infinity) => {
  const n = { home: 0, away: 0 };
  for (const k of attacks) if (k.best >= REAL && k.peak.t <= t) n[k.side]++;
  return n;
};

/**
 * The match in about `seconds` seconds: every goal, then the attacks that came closest, in the order they happened.
 * [{ from, to, t, side, attack, goal }]. Each starts a few seconds before the danger and ends just after it.
 */
export function highlights(data, attacks, seconds = 150) {
  const start = (t) => data.match.periods.findLast((p) => t >= p.start)?.start ?? 0,
    clip = (t, attack, goal) => ({
      from: Math.max(start(t), attack ? Math.max(attack.from - 1, t - 11) : t - 11),
      to: Math.min(data.match.duration, (goal ? goal.t : t) + (goal ? 3.5 : 2.5)),
      t,
      side: goal ? goal.side : attack.side,
      attack,
      goal,
    }),
    moment = (k) => (k.shot && k.shot.t >= k.peak.t - 6 ? k.shot.t : k.peak.t),
    picked = data.goals.map((g) => {
      const k = attacks.find((a) => a.goal === g) ?? null;
      return clip(g.t, k, g);
    }),
    length = () => picked.reduce((n, c) => n + c.to - c.from, 0),
    apart = (c) => picked.every((p) => c.from > p.to || c.to < p.from);
  for (const k of [...attacks].sort((a, b) => b.best - a.best)) {
    if (length() >= seconds) break;
    if (k.goal) continue;
    const c = clip(moment(k), k, null);
    if (apart(c)) picked.push(c);
  }
  return picked.sort((a, b) => a.from - b.from);
}

/**
 * What each touch was worth: the danger after it, less the danger before it. Losing the ball costs what the other team can do from there.
 * Calls each(action, value, kind) with kind 'pass', 'run' or 'lost'. A run is the ground a player covers between getting the ball and their next action.
 */
export function valueTouches(attacks, danger, each) {
  attacks.forEach((k, i) => {
    k.acts.forEach((a, j) => {
      const next = k.acts[j + 1];
      if (a.type === 'Shot') return; // a shot spends danger, it does not make any
      const before = danger.of(a);
      if (a.x2 !== undefined && a.success !== false && next) {
        const there = danger.at(a.x2, a.y2);
        each(a, there - before, a.type === 'Pass' ? 'pass' : 'run');
        if (next.type !== 'Shot' || !next.how) {
          const from = danger.of(next) - there;
          if (Math.abs(next.x - a.x2) + Math.abs(next.y - a.y2) > 1) each(next, from, 'run');
        }
      } else if (!next && attacks[i + 1] && attacks[i + 1].side !== k.side) {
        const x = a.x2 ?? a.x,
          y = a.y2 ?? a.y;
        each(a, -before - danger.at(120 - x, 80 - y), 'lost');
      }
    });
  });
}

/** The part of the pitch where at least `level` of attacks end in a goal, as one outline from the first place it is reached to the goal line. */
export function region(danger, level) {
  const edge = [];
  for (let y = 0; y <= 80; y++) {
    let x = 40;
    while (x < 120 && danger.at(x, y) < level) x += 0.5;
    if (x < 119.5) edge.push([x, y]);
  }
  if (!edge.length) return '';
  // A light smoothing, so the outline follows the shape and not the grid.
  const soft = edge.map(([, y], i) => {
    const near = edge.slice(Math.max(0, i - 2), i + 3);
    return [near.reduce((n, p) => n + p[0], 0) / near.length, y];
  });
  return `M120 ${edge[0][1]}L${soft.map(([x, y]) => `${x.toFixed(1)} ${y}`).join('L')}L120 ${edge.at(-1)[1]}Z`;
}
