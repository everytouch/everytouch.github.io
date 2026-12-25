// Turns one raw StatsBomb match into the small file the website loads.
import { STATS } from './statlist.js';

const ON_BALL = new Set([
  'Pass',
  'Ball Receipt*',
  'Carry',
  'Dribble',
  'Shot',
  'Clearance',
  'Interception',
  'Ball Recovery',
  'Miscontrol',
  'Dispossessed',
  'Block',
]);
const RELEASES_BALL = new Set(['Pass', 'Shot', 'Clearance']);
const SHORT_NAMES = { 16003: 'Fernando' }; // players not known by their last name
// "Di María" and "ter Stegen", not "María" and "Stegen".
const PARTICLE = /^(abu|al|ben|da|de|del|den|der|di|do|dos|el|la|las|le|lo|san|ter|van|von)$/i,
  SUFFIX = /^(j[uú]nior|jr\.?|filho|neto)$/i;
export function shortNameOf(name) {
  const words = name.split(' ');
  let i = words.length - 1;
  if (i > 0 && SUFFIX.test(words[i])) i--;
  while (i > 1 && PARTICLE.test(words[i - 1])) i--;
  if (i === 1 && PARTICLE.test(words[1]) && PARTICLE.test(words[0])) i = 0; // "De las Cuevas"
  return words.slice(i).join(' ');
}
// How a pass or shot was taken, and how it ended. engine.js holds the same lists in words.
const HOW = { Corner: 1, 'Free Kick': 2, 'Throw-in': 3, 'Goal Kick': 4, 'Kick Off': 5, Penalty: 6 };
const ENDED = {
  Blocked: 1,
  'Off T': 2,
  Wayward: 2,
  Post: 3,
  Saved: 4,
  'Saved Off Target': 4,
  'Saved to Post': 4,
  Out: 5,
  'Pass Offside': 6,
  Collected: 7,
  Smother: 7,
  Punch: 8,
  'Keeper Sweeper': 9,
};
const noteOf = (e) => {
  const d = e.pass ?? e.shot ?? e.goalkeeper;
  return d
    ? (HOW[d.type?.name] ?? 0) +
        16 * (ENDED[d.outcome?.name] ?? (e.goalkeeper && ENDED[d.type?.name]) ?? 0) +
        (d.body_part?.name === 'Head' ? 8 : 0)
    : 0;
};
const round = (n, d = 1) => Number(n.toFixed(d));
const seconds = (ts) => ts.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

export function buildMatch(events, lineups, meta) {
  // Join the halves into one timeline, measured in seconds since kick-off.
  const periods = [];
  for (const n of [1, 2, 3, 4]) {
    const inPeriod = events.filter((e) => e.period === n);
    if (!inPeriod.length) continue;
    const start = periods.at(-1)?.end ?? 0;
    periods.push({ n, start, end: start + Math.max(...inPeriod.map((e) => seconds(e.timestamp))) });
  }
  const timeOf = (e) => periods.find((p) => p.n === e.period).start + seconds(e.timestamp);
  const fullTime = periods.at(-1).end;
  const played = events.filter((e) => e.period <= 4).sort((a, b) => timeOf(a) - timeOf(b) || a.index - b.index);
  const sideOf = (team) => (team.name === meta.home ? 'home' : 'away');

  const roster = new Map(lineups.flatMap((t) => t.lineup.map((p) => [p.player_id, p])));
  const players = new Map();
  const enter = (id, side, t, position) => {
    if (!players.has(id)) {
      const p = roster.get(id);
      const name = (p.player_nickname || p.player_name).replaceAll("''", "'");
      players.set(id, {
        id,
        name,
        shortName: SHORT_NAMES[id] ?? shortNameOf(name),
        number: p.jersey_number,
        side,
        position: position?.name ?? null,
        positionId: position?.id ?? null,
        goalkeeper: position?.id === 1,
        spells: [],
      });
    }
    players.get(id).spells.push([round(t, 3), round(fullTime, 3)]);
  };
  const leave = (id, t) => {
    const s = players.get(id)?.spells.at(-1);
    if (s && s[1] === round(fullTime, 3)) s[1] = round(t, 3);
  };

  for (const e of played) {
    const t = timeOf(e);
    const name = e.type.name;
    if (name === 'Starting XI') for (const p of e.tactics.lineup) enter(p.player.id, sideOf(e.team), 0, p.position);
    if (name === 'Substitution') {
      leave(e.player.id, t);
      const id = e.substitution.replacement.id;
      enter(id, sideOf(e.team), t, played.find((x) => x.player?.id === id && x.position)?.position ?? e.position);
    }
    if (name === 'Player Off') leave(e.player.id, t);
    if (name === 'Player On' && players.get(e.player.id).spells.at(-1)[1] < round(fullTime, 3))
      enter(e.player.id, sideOf(e.team), t, e.position);
    const card = e.foul_committed?.card?.name ?? e.bad_behaviour?.card?.name;
    if (card === 'Red Card' || card === 'Second Yellow') leave(e.player.id, t);
  }

  const actions = [];
  const goals = [];
  const sightings = []; // where everyone in frame stood at each shot
  let onBall = null;
  for (const e of played) {
    const t = round(timeOf(e), 3);
    const name = e.type.name;
    if ((name === 'Shot' && e.shot.outcome.name === 'Goal') || name === 'Own Goal For') {
      const by =
        name === 'Shot'
          ? e.player
          : played.find((x) => x.type.name === 'Own Goal Against' && e.related_events?.includes(x.id))?.player;
      goals.push({ t, side: sideOf(e.team), playerId: by?.id ?? null, ownGoal: name !== 'Shot' });
    }
    if (!e.player || !e.location) continue;
    const player = players.get(e.player.id);

    const stats = {};
    const touching =
      (ON_BALL.has(name) && !e.ball_receipt?.outcome && !e.ball_recovery?.recovery_failure) ||
      (name === 'Duel' && e.duel.type.name === 'Tackle');
    if (touching) {
      if (onBall !== player.id) stats.touches = 1;
      onBall = RELEASES_BALL.has(name) ? null : player.id;
    }
    for (const s of STATS) if (s.test?.(e)) stats[s.key] = s.value ? round(s.value(e), 4) : 1;

    const detail = e.pass ?? e.carry ?? e.shot;
    const action = {
      t,
      playerId: player.id,
      type: name.replace('*', ''),
      x: round(e.location[0]),
      y: round(e.location[1]),
    };
    if (detail?.end_location)
      Object.assign(action, {
        x2: round(detail.end_location[0]),
        y2: round(detail.end_location[1]),
        duration: round(e.duration ?? 0, 2),
      });
    if (name === 'Pass') action.success = !e.pass.outcome;
    if (name === 'Shot') action.success = e.shot.outcome.name === 'Goal';
    if (!player.goalkeeper && Object.keys(stats).length) action.stats = stats;
    const note = noteOf(e);
    if (note) action.note = note;
    actions.push(action);

    for (const f of e.shot?.freeze_frame ?? []) {
      // Freeze frames use the shooter's direction of attack, so flip opponents into their own.
      const [x, y] = f.teammate ? f.location : [120 - f.location[0], 80 - f.location[1]];
      sightings.push({ t, playerId: f.player.id, x: round(x), y: round(y) });
    }
  }

  return {
    match: {
      ...meta,
      duration: round(fullTime, 3),
      periods: periods.map((p) => ({ n: p.n, start: round(p.start, 3), end: round(p.end, 3) })),
    },
    stats: STATS.map(({ key, label, group, help, decimals = 0 }) => ({ key, label, group, help, decimals })),
    players: [...players.values()],
    goals,
    actions,
    sightings,
  };
}

// Same data, written as short rows so a match is quick to load. engine.js unpacks it.
export function packMatch(m) {
  const index = new Map(m.players.map((p, i) => [p.id, i])),
    types = [...new Set(m.actions.map((a) => a.type))];
  const trim = (row) => {
    while (row.length && row.at(-1) == null) row.pop();
    return row.map((v) => v ?? null);
  };
  return {
    ...m,
    types,
    actions: m.actions.map((a) =>
      trim([
        a.t,
        index.get(a.playerId),
        types.indexOf(a.type),
        a.x,
        a.y,
        maskOf(a.stats),
        a.x2,
        a.y2,
        a.duration,
        a.success === undefined ? null : Number(a.success),
        a.stats?.xg,
        a.note,
      ]),
    ),
    sightings: m.sightings.filter((s) => index.has(s.playerId)).map((s) => [s.t, index.get(s.playerId), s.x, s.y]),
  };
}
/** One bit per stat, in STATS order. */
export const maskOf = (stats) =>
  STATS.reduce((mask, s, i) => (stats?.[s.key] !== undefined ? mask | (1 << i) : mask), 0);
