// Measures a match the way a club's analyst would: chances, pressing, where attacks went, set pieces, who passed to whom, and a line for every player.
// The match report, the team reports and the player search all use this file, so one number means the same thing everywhere.
// It needs only events, so it works on any match file in the site's format, including one somebody brings themselves.
import { findAttacks, REAL, valueTouches } from './danger.js';
import { addXG } from './xg.js';

export const METRES = [105 / 120, 68 / 80]; // from the site's 120 by 80 to metres on a full-size pitch
const SIDES = ['home', 'away'],
  other = (s) => (s === 'home' ? 'away' : 'home'),
  sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
export const inBox = (x, y) => x >= 102 && y >= 18 && y <= 62;
const THIRD = 80, // the last third starts here
  HIGH = 80, // a ball won here is within 35 metres of the goal line
  LANES = ['left', 'middle', 'right'],
  lane = (y) => LANES[y < 80 / 3 ? 0 : y > 160 / 3 ? 2 : 1];
export const SET_PIECE = 15; // a shot within this many seconds of a corner or free kick counts as from it

/** How a shot came about: penalty, free kick, corner, set piece or open play. */
function origin(shot, acts) {
  if (shot.how === 'penalty') return 'penalty';
  if (shot.how === 'free kick') return 'free kick';
  const from = acts.findLast(
    (a) => a.t <= shot.t && shot.t - a.t < SET_PIECE && ['corner', 'free kick'].includes(a.how),
  );
  if (shot.how === 'corner' || from?.how === 'corner') return 'corner';
  return from && (from.x2 ?? from.x) >= 85 ? 'free kick' : 'open play';
}
/** Who each completed pass reached: Map(pass => playerId). */
function receivers(data, side) {
  const to = new Map(),
    { actions } = data;
  actions.forEach((a, i) => {
    if (a.type !== 'Pass' || !a.success) return;
    for (let j = i + 1; j < Math.min(actions.length, i + 12); j++) {
      const b = actions[j];
      if (b.t > a.t + (a.duration ?? 0) + 2.5) break;
      if (b.type === 'Ball Receipt' && b.playerId !== a.playerId && side.get(b.playerId) === side.get(a.playerId)) {
        to.set(a, b.playerId);
        break;
      }
    }
  });
  return to;
}

/**
 * Everything worth knowing about one match.
 * data: an unpacked match. danger: from openDanger. model: from openXG, used where the file has no expected goals of its own.
 */
export function measure(data, danger, model) {
  const { match, players } = data,
    side = new Map(players.map((p) => [p.id, p.side])),
    attacks = findAttacks(data, danger),
    ours = addXG(attacks, model),
    theirs = data.stats.some((s) => s.key === 'xg'),
    xgOf = (a) => (theirs ? (a.stats?.xg ?? 0) : (ours.get(a) ?? 0)),
    to = receivers(data, side),
    full = match.duration,
    shots = [],
    moments = [], // for cutting film: { what, side, t, id }
    person = new Map(
      players.map((p) => [
        p.id,
        {
          id: p.id,
          minutes: sum(p.spells, ([on, off]) => off - on) / 60,
          xg: 0,
          xa: 0,
          danger: 0,
          box: 0,
          third: 0,
          crosses: 0,
          crossed: 0,
          long: 0,
          longed: 0,
          ...Object.fromEntries(data.stats.map((s) => [s.key, 0])),
        },
      ]),
    ),
    team = Object.fromEntries(
      SIDES.map((s) => [
        s,
        {
          goals: 0,
          xg: 0,
          shots: 0,
          target: 0,
          big: 0,
          ball: 0,
          passes: 0,
          completed: 0,
          third: 0,
          entries: { left: 0, middle: 0, right: 0 },
          entryDanger: { left: 0, middle: 0, right: 0 },
          boxed: 0,
          boxTouches: 0,
          danger: 0,
          dangerous: 0,
          pressed: 0, // the other team's passes in their own 60 percent of the pitch
          challenges: 0, // tackles, interceptions and fouls up there
          won: 0,
          high: 0,
          highShots: 0,
          wonAt: 0,
          breaks: 0,
          breakShots: 0,
          spells: 0,
          corners: 0,
          cornerShots: 0,
          cornerXG: 0,
          freeKicks: 0,
          setXG: 0,
          setGoals: 0,
          longest: 0,
          parts: Array.from({ length: 6 }, () => ({ xg: 0, danger: 0, goals: 0 })), // fifteen minutes each, stoppage time with the last
        },
      ]),
    );
  const part = (t) => {
    const p = match.periods.findLast((q) => t >= q.start) ?? match.periods[0],
      into = Math.floor((t - p.start) / 900);
    return p.n > 2 ? 5 : Math.min(2, into) + (p.n === 2 ? 3 : 0);
  };

  for (const g of data.goals) {
    team[g.side].goals++;
    team[g.side].parts[part(g.t)].goals++;
  }
  attacks.forEach((k, i) => {
    const t = team[k.side],
      was = attacks[i - 1],
      first = k.acts[0],
      passes = k.acts.filter((a) => a.type === 'Pass' && a.success).length;
    t.ball += k.to - k.from + 1.5;
    t.danger += k.best;
    t.parts[part(k.peak.t)].danger += k.best;
    if (k.best >= REAL) t.dangerous++;
    if (passes >= 10) t.spells++;
    t.longest = Math.max(t.longest, passes);
    const shot = k.acts.find((a) => a.type === 'Shot');
    if (was && was.side !== k.side && !first.how && k.from - was.to < 12) {
      // The ball changed hands in open play.
      t.won++;
      t.wonAt += first.x;
      if (first.x >= HIGH) {
        t.high++;
        moments.push({ what: 'high', side: k.side, t: k.from, id: first.playerId });
        if (shot && shot.t - k.from < 20) t.highShots++;
      }
      if (first.x < 60) {
        const real = k.acts.find((a) => danger.of(a) >= REAL || a.type === 'Shot');
        if (real && real.t - k.from < 15) {
          t.breaks++;
          moments.push({ what: 'breaks', side: k.side, t: k.from, id: first.playerId });
          if (shot && shot.t - k.from < 20) t.breakShots++;
        }
      }
    }
    // Where the ball went into the last third and into the box: once each time it gets there.
    k.acts.forEach((a, j) => {
      const next = k.acts[j + 1],
        [x, y] = a.x2 !== undefined && a.success !== false ? [a.x2, a.y2] : next ? [next.x, next.y] : [a.x, a.y],
        p = person.get(a.playerId);
      if (inBox(a.x, a.y)) {
        t.boxTouches++;
        p.box++;
      }
      if (a.how === 'corner') return;
      if (a.x < THIRD && x >= THIRD) {
        t.entries[lane(y)]++;
        moments.push({ what: 'third', side: k.side, t: a.t, id: a.playerId });
        t.entryDanger[lane(y)] += k.best;
        if (a.type === 'Pass') p.third++;
      }
      if (!inBox(a.x, a.y) && inBox(x, y)) {
        t.boxed++;
        moments.push({ what: 'box', side: k.side, t: a.t, id: a.playerId });
      }
    });
    for (const a of k.acts) {
      if (a.type !== 'Shot') continue;
      const xg = xgOf(a),
        how = origin(a, k.acts),
        maker = k.acts[k.acts.indexOf(a) - 1];
      shots.push({
        t: a.t,
        side: k.side,
        playerId: a.playerId,
        x: a.x,
        y: a.y,
        x2: a.x2,
        y2: a.y2,
        xg,
        how,
        header: Boolean(a.header),
        goal: Boolean(a.success),
        ended: a.ended,
        from: maker?.type === 'Pass' && a.t - maker.t < 8 ? maker.playerId : null,
      });
      person.get(a.playerId).xg += xg;
      if (maker?.type === 'Pass' && maker.playerId !== a.playerId && a.t - maker.t < 8)
        person.get(maker.playerId).xa += xg;
      t.shots++;
      t.xg += xg;
      t.parts[part(a.t)].xg += xg;
      if (xg >= 0.3) t.big++;
      if (a.success || a.ended === 'saved' || a.stats?.shots_on_target) t.target++;
      if (how === 'corner' || how === 'free kick') {
        t.setXG += xg;
        if (a.success) t.setGoals++;
      }
      if (how === 'corner') {
        t.cornerShots++;
        t.cornerXG += xg;
      }
    }
  });
  for (const a of data.actions) {
    const s = side.get(a.playerId),
      t = team[s],
      p = person.get(a.playerId);
    for (const [k, v] of Object.entries(a.stats ?? {})) if (k !== 'xg') p[k] += v;
    if (a.type === 'Pass') {
      t.passes++;
      if (a.success) t.completed++;
      if (a.x >= THIRD) t.third++;
      if (a.x < 72) team[other(s)].pressed++;
      if (a.how === 'corner') {
        t.corners++;
        moments.push({ what: 'corners', side: s, t: a.t, id: a.playerId });
      }
      if (a.how === 'free kick' && (a.x2 ?? a.x) >= 85) t.freeKicks++;
      if (!a.how && a.x2 !== undefined) {
        const far = Math.hypot((a.x2 - a.x) * METRES[0], (a.y2 - a.y) * METRES[1]) >= 32;
        if (far) {
          p.long++;
          if (a.success) p.longed++;
        }
        if (a.x > 85 && (a.y < 21 || a.y > 59) && a.x2 > 100 && a.y2 > 18 && a.y2 < 62) {
          p.crosses++;
          if (a.success) p.crossed++;
        }
      }
    }
    if (a.x > 48 && (a.stats?.tackles || a.stats?.interceptions || a.stats?.fouls)) t.challenges++;
  }
  valueTouches(attacks, danger, (a, v, kind) => {
    if (!a.how && kind !== 'lost') person.get(a.playerId).danger += v;
  });

  const both = (f) => f(team.home) + f(team.away),
    share = (s, f) => (both(f) ? f(team[s]) / both(f) : 0.5);
  for (const s of SIDES) {
    const t = team[s];
    t.possession = share(s, (x) => x.passes); // the usual way to count it: the share of all passes
    t.tilt = share(s, (x) => x.third);
    t.ppda = t.challenges ? t.pressed / t.challenges : null;
    t.wonAt = t.won ? t.wonAt / t.won : null;
  }

  return {
    match,
    team,
    shots,
    moments,
    attacks,
    people: person,
    xgIs: theirs ? 'theirs' : 'ours',
    to,
    full,
    network: (s) => network(data, s, to, side),
  };
}

/** Who passed to whom, from kick-off until the first change of line-up, so that every circle is a player who was on all that time. */
function network(data, s, to, side) {
  const mine = data.players.filter((p) => p.side === s),
    start = mine.filter((p) => p.spells[0]?.[0] === 0),
    until = Math.min(
      ...start.map((p) => p.spells[0][1]),
      ...mine.filter((p) => p.spells[0]?.[0] > 0).map((p) => p.spells[0][0]),
      data.match.duration,
    ),
    at = new Map(start.map((p) => [p.id, { p, n: 0, x: 0, y: 0, made: 0 }])),
    pairs = new Map();
  for (const a of data.actions) {
    if (a.t > until || side.get(a.playerId) !== s || a.type !== 'Pass' || !a.success || a.how === 'corner') continue;
    const from = at.get(a.playerId),
      got = at.get(to.get(a));
    if (!from) continue;
    from.x += a.x;
    from.y += a.y;
    from.n++;
    from.made++;
    if (!got) continue;
    got.x += a.x2 ?? a.x;
    got.y += a.y2 ?? a.y;
    got.n++;
    const key = [a.playerId, to.get(a)].sort((x, y) => x - y).join('|');
    pairs.set(key, (pairs.get(key) ?? 0) + 1);
  }
  const list = [...at.values()].filter((q) => q.n > 2).map((q) => ({ ...q, x: q.x / q.n, y: q.y / q.n })),
    known = new Set(list.map((q) => q.p.id));
  return {
    until,
    players: list,
    pairs: [...pairs]
      .map(([k, n]) => ({ ids: k.split('|').map(Number), n }))
      .filter((q) => q.ids.every((id) => known.has(id)))
      .sort((a, b) => b.n - a.n),
  };
}

/** Everything about a player's season that is worth comparing, per 90 minutes or as a share. `s` holds season totals with the names used above. */
export const QUALITIES = [
  {
    key: 'npxg',
    label: 'Chances taken',
    unit: 'xG',
    group: 'Scoring',
    help: 'Expected goals from their shots, without penalties.',
    of: (s) => s.npxg,
    d: 2,
  },
  { key: 'shots', label: 'Shots', group: 'Scoring', help: 'All shots.', of: (s) => s.shots, d: 1 },
  {
    key: 'finish',
    label: 'Goals above expected',
    group: 'Scoring',
    help: 'Goals minus expected goals, without penalties. It swings a lot from season to season.',
    of: (s) => s.npg - s.npxg,
    d: 2,
    sign: true,
  },
  {
    key: 'box',
    label: 'Touches in the box',
    group: 'Scoring',
    help: 'Actions with the ball in the other team’s penalty area.',
    of: (s) => s.box,
    d: 1,
  },
  {
    key: 'xa',
    label: 'Chances made',
    unit: 'xA',
    group: 'Creating',
    help: 'Expected goals of the shots their passes led to.',
    of: (s) => s.xa,
    d: 2,
  },
  {
    key: 'intobox',
    label: 'Passes into the box',
    group: 'Creating',
    help: 'Completed passes from outside the box to inside it.',
    of: (s) => s.passes_into_box,
    d: 1,
  },
  {
    key: 'crossed',
    label: 'Crosses that arrive',
    group: 'Creating',
    help: 'Completed crosses.',
    of: (s) => s.crossed,
    d: 1,
  },
  {
    key: 'danger',
    label: 'Danger added',
    group: 'Creating',
    help: 'How much more likely a goal was after their passes and runs, in goals.',
    of: (s) => s.danger,
    d: 2,
    sign: true,
  },
  {
    key: 'dribbles',
    label: 'Dribbles that work',
    group: 'On the ball',
    help: 'Opponents beaten with the ball.',
    of: (s) => s.dribbles,
    d: 1,
  },
  {
    key: 'progress',
    label: 'Passes forward',
    group: 'On the ball',
    help: 'Completed passes that end at least 25% closer to goal.',
    of: (s) => s.progressive_passes,
    d: 1,
  },
  {
    key: 'third',
    label: 'Passes into the last third',
    group: 'On the ball',
    help: 'Completed passes that take the ball into the last third.',
    of: (s) => s.third,
    d: 1,
  },
  {
    key: 'safe',
    label: 'Pass completion',
    group: 'On the ball',
    help: 'Share of passes that reach a teammate.',
    share: (s) => [s.passes, s.passes_attempted],
    d: 0,
  },
  {
    key: 'longed',
    label: 'Long passes that arrive',
    group: 'On the ball',
    help: 'Completed passes of 32 meters or more.',
    of: (s) => s.longed,
    d: 1,
  },
  {
    key: 'duels',
    label: 'Defensive duels won',
    group: 'Defending',
    help: 'Times they stopped the player with the ball.',
    of: (s) => s.tackles_won,
    d: 1,
  },
  {
    key: 'stops',
    label: 'Defensive duels, share won',
    group: 'Defending',
    help: 'Share of defensive duels won.',
    share: (s) => [s.tackles_won, s.tackles],
    d: 0,
  },
  {
    key: 'cuts',
    label: 'Interceptions',
    group: 'Defending',
    help: 'Passes cut out.',
    of: (s) => s.interceptions,
    d: 1,
  },
  {
    key: 'clears',
    label: 'Clearances',
    group: 'Defending',
    help: 'Balls cleared away from danger.',
    of: (s) => s.clearances,
    d: 1,
  },
  {
    key: 'air',
    label: 'Headers won',
    group: 'Defending',
    help: 'High balls won against an opponent.',
    of: (s) => s.aerials_won,
    d: 1,
  },
];
/** A quality's value for one player: per 90 minutes, or a share in percent. */
export const valueOf = (q, s) => {
  if (!q.share) return (q.of(s) / s.minutes) * 90;
  const [a, b] = q.share(s);
  return b ? (a / b) * 100 : 0;
};
