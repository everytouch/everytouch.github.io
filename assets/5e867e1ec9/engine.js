// The tracker's brain. Any UI can import this. Times are seconds since kick-off.
// "Pitch" coordinates: 120 x 80, home team attacking right, away team attacking left, all match.

export const DEFAULTS = { fade: 6, followX: 1, followY: 0.45, sureWithin: 3, edge: 13 };

// Typical spot for each StatsBomb position id, used when a player has few actions to go on.
const TYPICAL = {
  1: [8, 40],
  2: [42, 68],
  3: [30, 50],
  4: [29, 40],
  5: [30, 30],
  6: [42, 12],
  7: [50, 70],
  8: [50, 10],
  9: [48, 50],
  10: [46, 40],
  11: [48, 30],
  12: [62, 66],
  13: [55, 50],
  14: [55, 40],
  15: [55, 30],
  16: [62, 14],
  17: [74, 66],
  18: [72, 54],
  19: [72, 40],
  20: [72, 26],
  21: [74, 14],
  22: [78, 48],
  23: [80, 40],
  24: [78, 32],
  25: [74, 40],
};

const HOLDS = new Set([
  'Pass',
  'Ball Receipt',
  'Carry',
  'Dribble',
  'Shot',
  'Clearance',
  'Interception',
  'Ball Recovery',
  'Foul Won',
]);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const flip = ([x, y], side) => (side === 'home' ? [x, y] : [120 - x, 80 - y]);
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

// Index of the last item at or before time t, or -1.
function lastBefore(list, t) {
  let lo = 0,
    hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (list[mid].t <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
function between(track, t) {
  const i = lastBefore(track, t);
  if (i < 0) return [track[0].x, track[0].y];
  const a = track[i],
    b = track[i + 1];
  if (!b || b.t === a.t) return [a.x, a.y];
  const f = (t - a.t) / (b.t - a.t);
  return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f];
}

// How a pass or shot was taken and how it ended, numbered as in engine/build_match.mjs.
const HOW = ['', 'corner', 'free kick', 'throw-in', 'goal kick', 'kick-off', 'penalty'],
  ENDED = ['', 'blocked', 'missed', 'post', 'saved', 'out', 'offside', 'collects', 'punches', 'sweeps'];

/** Turns a packed match file back into full records. */
export function unpackMatch(file) {
  const id = (i) => file.players[i].id;
  return {
    ...file,
    actions: file.actions.map(([t, p, type, x, y, mask, x2, y2, duration, success, xg, note]) => {
      const a = { t, playerId: id(p), type: file.types[type], x, y };
      if (x2 != null) Object.assign(a, { x2, y2, duration });
      if (success != null) a.success = Boolean(success);
      if (note) {
        if (note & 7) a.how = HOW[note & 7];
        if (note & 8) a.header = true;
        if (note >> 4) a.ended = ENDED[note >> 4];
      }
      if (mask) {
        a.stats = {};
        file.stats.forEach((s, i) => {
          if (mask & (1 << i)) a.stats[s.key] = s.key === 'xg' ? xg : 1;
        });
      }
      return a;
    }),
    sightings: file.sightings.map(([t, p, x, y]) => ({ t, playerId: id(p), x, y })),
  };
}

export const SPRINT = 25; // km/h
/** Reads a match where cameras followed everyone: where each player and the ball was, 2.5 times a second, and each player's speed every second. */
function openTrack({ hz, step, ball, players }, ids) {
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
    balls = new Int16Array(bytes(ball).buffer),
    people = new Map();
  for (const p of players) {
    const moves = new Int8Array(bytes(p.moves).buffer),
      at = new Float32Array(moves.length),
      [x, y] = p.start,
      now = [x, y],
      raw = bytes(p.v),
      n = raw.length;
    for (let i = 0; i < moves.length; i++) {
      now[i & 1] += moves[i];
      at[i] = now[i & 1] / 10;
    }
    // Running so far, added up second by second. Speeds from moments out of the picture are the source's guess, so they never count as a sprint or a top speed.
    const speed = new Float32Array(n),
      hidden = new Uint8Array(n),
      far = new Float32Array(n + 1),
      top = new Float32Array(n + 1),
      sprints = new Uint16Array(n + 1);
    let going = false;
    for (let i = 0; i < n; i++) {
      speed[i] = (raw[i] & 127) * step;
      hidden[i] = raw[i] >> 7;
      const fast = !hidden[i] && speed[i] >= SPRINT;
      far[i + 1] = far[i] + speed[i] / 3600;
      top[i + 1] = hidden[i] ? top[i] : Math.max(top[i], speed[i]);
      sprints[i + 1] = sprints[i] + (fast && !going ? 1 : 0);
      going = fast;
    }
    people.set(ids[p.p], { from: p.from, start: p.from / hz, at, speed, hidden, far, top, sprints });
  }
  const mix = (list, scale, f) => {
    const last = list.length / 2 - 1,
      g = clamp(f, 0, last),
      i = Math.floor(g),
      j = Math.min(last, i + 1),
      k = g - i;
    return [0, 1].map((n) => (list[i * 2 + n] + (list[j * 2 + n] - list[i * 2 + n]) * k) / scale);
  };
  const second = (p, t) => clamp(Math.floor(t - p.start), 0, p.speed.length - 1);
  return {
    people,
    ballAt: (t) => mix(balls, 10, t * hz),
    at(id, t) {
      const p = people.get(id),
        [x, y] = mix(p.at, 1, t * hz - p.from);
      return { playerId: id, x, y, estimated: Boolean(p.hidden[second(p, t)]) };
    },
    speedAt(id, t) {
      const p = people.get(id);
      return p.speed[second(p, t)];
    },
    totals(id, t) {
      const p = people.get(id);
      if (!p) return { distance: 0, sprints: 0, top_speed: 0 };
      const i = clamp(Math.floor(t - p.start), 0, p.speed.length);
      return { distance: p.far[i], sprints: p.sprints[i], top_speed: p.top[i] };
    },
    /** Where a player was, gathered into squares of 4 yards so a whole match stays quick to draw. For sprints, only while sprinting. */
    points(id, key, t, from) {
      const p = people.get(id),
        squares = new Map();
      if (!p) return [];
      const last = Math.min(p.speed.length - 1, Math.floor(t - p.start));
      for (let i = Math.max(0, Math.ceil(from - p.start)); i <= last; i++) {
        if (key === 'sprints' && (p.hidden[i] || p.speed[i] < SPRINT)) continue;
        const j = Math.min(p.at.length / 2 - 1, Math.round(i * hz)),
          x = p.at[j * 2],
          y = p.at[j * 2 + 1],
          where = Math.floor(x / 4) * 100 + Math.floor(y / 4),
          q = squares.get(where);
        if (q) {
          q.value++;
          q.t = p.start + i;
          q.x += (x - q.x) / q.value;
          q.y += (y - q.y) / q.value;
        } else squares.set(where, { t: p.start + i, x, y, value: 1 });
      }
      return [...squares.values()];
    },
    middle(id) {
      const { at } = people.get(id);
      let x = 0,
        y = 0;
      for (let i = 0; i < at.length; i += 2) {
        x += at[i];
        y += at[i + 1];
      }
      return [(x * 2) / at.length, (y * 2) / at.length];
    },
  };
}

export function createTracker(data, options = {}) {
  const cfg = { ...DEFAULTS, useSightings: true, ...options };
  const players = new Map(data.players.map((p) => [p.id, p]));
  const byPlayer = new Map(data.players.map((p) => [p.id, []]));
  const known = new Map(data.players.map((p) => [p.id, []]));
  const ball = [],
    track = data.track
      ? openTrack(
          data.track,
          data.players.map((p) => p.id),
        )
      : null,
    runs = new Set(track ? data.stats.filter((s) => s.track).map((s) => s.key) : []),
    ballAt = track ? track.ballAt : (t) => between(ball, t);

  const actions = data.actions.map((a) => {
    const { side } = players.get(a.playerId);
    const [x, y] = flip([a.x, a.y], side);
    const out = { ...a, x, y };
    if (a.x2 !== undefined) [out.x2, out.y2] = flip([a.x2, a.y2], side);
    byPlayer.get(a.playerId).push(out);
    known.get(a.playerId).push({ t: a.t, x, y });
    if (a.type === 'Carry') known.get(a.playerId).push({ t: a.t + a.duration, x: out.x2, y: out.y2 });
    if (a.type !== 'Pressure' && a.type !== 'Run') {
      ball.push({ t: a.t, x, y });
      if (a.x2 !== undefined) ball.push({ t: a.t + a.duration, x: out.x2, y: out.y2 });
    }
    return out;
  });
  // Who each pass reached: the next teammate to receive the ball.
  const sideOf = (a) => players.get(a.playerId).side;
  actions.forEach((a, i) => {
    if (a.type === 'Pass' && a.success)
      a.to = actions
        .slice(i + 1, i + 12)
        .find(
          (b) =>
            b.type === 'Ball Receipt' &&
            b.playerId !== a.playerId &&
            sideOf(b) === sideOf(a) &&
            b.t <= a.t + a.duration + 2,
        )?.playerId;
  });
  const holding = actions.filter((a) => HOLDS.has(a.type) || a.ended === 'collects');
  if (cfg.useSightings)
    for (const s of data.sightings) {
      const [x, y] = flip([s.x, s.y], players.get(s.playerId).side);
      known.get(s.playerId).push({ t: s.t, x, y });
    }
  for (const list of [ball, ...known.values()]) list.sort((a, b) => a.t - b.t);

  // Each player's usual spot: their own typical location, leaning on their position if they had few actions.
  const usual = new Map(
    data.players.map((p) => {
      const own = known.get(p.id),
        n = own.length,
        typical = flip(TYPICAL[p.positionId] ?? [60, 40], p.side);
      const mix = (axis, i) => (n ? (n * median(own.map((k) => k[axis])) + 10 * typical[i]) / (n + 10) : typical[i]);
      return [p.id, [mix('x', 0), mix('y', 1)]];
    }),
  );
  const ballSmooth = (t) => {
    const near = [-4, -2, 0, 2, 4].map((d) => between(ball, t + d));
    return [mean(near.map((p) => p[0])), mean(near.map((p) => p[1]))];
  };

  const onPitch = (p, t) =>
    p.spells.some(([on, off], i) => t >= on && (t < off || (off === data.match.duration && i === p.spells.length - 1)));

  // Exact when the player acts. Otherwise their usual spot, shifted toward the ball.
  function positionOf(p, t, ballNow) {
    if (track?.people.has(p.id)) return track.at(p.id, t);
    ballNow ??= ballSmooth(t);
    const list = known.get(p.id),
      i = lastBefore(list, t);
    const gap = Math.min(i >= 0 ? t - list[i].t : Infinity, list[i + 1] ? list[i + 1].t - t : Infinity);
    const [ux, uy] = usual.get(p.id),
      hold = p.goalkeeper ? 0.25 : 1;
    const guess = [
      clamp(ux + cfg.followX * hold * (ballNow[0] - 60), cfg.edge, 120 - cfg.edge),
      clamp(uy + cfg.followY * hold * (ballNow[1] - 40), 3, 77),
    ];
    if (p.goalkeeper)
      guess[0] =
        p.side === 'home'
          ? Math.max(3, ux + cfg.followX * hold * (ballNow[0] - 60))
          : Math.min(117, ux + cfg.followX * hold * (ballNow[0] - 60));
    const w = gap === Infinity ? 1 : 1 - Math.exp(-gap / cfg.fade);
    const path = list.length ? between(list, t) : guess;
    return {
      playerId: p.id,
      x: clamp(path[0] * (1 - w) + guess[0] * w, 0, 120),
      y: clamp(path[1] * (1 - w) + guess[1] * w, 0, 80),
      estimated: gap > cfg.sureWithin,
    };
  }

  const statPoints = (playerId, key, t = Infinity, from = -1) =>
    runs.has(key)
      ? track.points(playerId, key, t, from)
      : byPlayer
          .get(playerId)
          .filter((a) => a.t <= t && a.t > from && a.stats?.[key] !== undefined)
          .map((a) => ({ t: a.t, x: a.x, y: a.y, value: a.stats[key], x2: a.x2, y2: a.y2 }));

  return {
    data,
    players: data.players,
    stats: data.stats,
    duration: data.match.duration,
    outfield: data.players.filter((p) => !p.goalkeeper),
    player: (id) => players.get(id),

    /** Everyone on the pitch at time t: [{ playerId, x, y, estimated }] */
    positionsAt(t) {
      const b = track ? null : ballSmooth(t);
      return data.players.filter((p) => onPitch(p, t)).map((p) => positionOf(p, t, b));
    },
    /** Where everyone on the pitch at the end usually was during the match. */
    usualPositions: () =>
      data.players
        .filter((p) => onPitch(p, data.match.duration))
        .map((p) => {
          const [x, y] = track?.people.has(p.id) ? track.middle(p.id) : usual.get(p.id);
          return { playerId: p.id, x, y, estimated: false };
        }),
    positionOf: (id, t) => positionOf(players.get(id), t),
    ballAt,
    /** Were all players followed by cameras? Then positions are real, and speeds (km/h) are known. */
    tracked: Boolean(track),
    speedAt: (id, t) => (track?.people.has(id) ? track.speedAt(id, t) : null),

    /** Who has the ball at time t: the player on it, and during a pass also the player it is going to. */
    onBall(t) {
      const a = holding[lastBefore(holding, t)];
      return !a || t - a.t > 12 ? [] : a.to && t <= a.t + a.duration ? [a.playerId, a.to] : [a.playerId];
    },
    actions,
    /** Where a player recorded a stat, up to time t and after `from`. This feeds the heatmap. */
    statPoints,
    /** All of a player's totals up to time t: { passes: 12, ... } */
    totalsAt(playerId, t = Infinity) {
      const totals = Object.fromEntries(data.stats.map((s) => [s.key, 0]));
      for (const a of byPlayer.get(playerId)) {
        if (a.t > t) break;
        for (const k in a.stats) totals[k] += a.stats[k];
      }
      return track ? Object.assign(totals, track.totals(playerId, t)) : totals;
    },
    /** The hottest this player's map gets, in the whole match or in any stretch of this many seconds. Heat drawn on this scale builds up. */
    heatMax(playerId, key, seconds) {
      if (!seconds) return heatGrid(statPoints(playerId, key)).max;
      if (!runs.has(key)) return windowMax(statPoints(playerId, key), seconds);
      let top = 0;
      for (let t = 300; t < data.match.duration + 300; t += 300)
        top = Math.max(top, heatGrid(statPoints(playerId, key, t, t - seconds)).max);
      return top;
    },
    /** Every outfield player ranked on one stat up to time t. */
    leaderboard(key, t = Infinity) {
      return this.outfield
        .map((p) => ({ player: p, value: this.totalsAt(p.id, t)[key] }))
        .sort((a, b) => b.value - a.value || a.player.name.localeCompare(b.player.name));
    },
    /** Passes, carries and shots in the last few seconds, for drawing arrows. */
    recentMoves(t, seconds = 4) {
      const out = [];
      for (let i = lastBefore(actions, t); i >= 0 && actions[i].t > t - seconds; i--) {
        const a = actions[i];
        if (
          (['Pass', 'Shot', 'Run'].includes(a.type) && a.x2 !== undefined) ||
          (a.type === 'Carry' && Math.hypot(a.x2 - a.x, a.y2 - a.y) >= 3)
        )
          out.push({ ...a, age: t - a.t });
      }
      return out;
    },
    /** Both teams' numbers up to time t, goalkeepers' passes included. */
    teamsAt(t = Infinity) {
      const make = () => ({ passes: 0, completed: 0, ...Object.fromEntries(data.stats.map((s) => [s.key, 0])) }),
        out = { home: make(), away: make() };
      for (const a of actions) {
        if (a.t > t) break;
        const team = out[players.get(a.playerId).side];
        for (const k in a.stats) if (k !== 'passes') team[k] += a.stats[k];
        if (a.type === 'Pass') {
          team.passes++;
          if (a.success) team.completed++;
        }
      }
      if (track)
        for (const p of data.players) {
          const team = out[p.side],
            n = track.totals(p.id, t);
          team.distance += n.distance;
          team.sprints += n.sprints;
          team.top_speed = Math.max(team.top_speed, n.top_speed);
        }
      const all = out.home.passes + out.away.passes;
      for (const side of ['home', 'away']) {
        out[side].possession = all ? (out[side].passes / all) * 100 : 50;
        out[side].accuracy = out[side].passes ? (out[side].completed / out[side].passes) * 100 : 0;
      }
      return out;
    },
    /** Every shot, in order: { t, side, playerId, xg, goal, x, y } */
    shots: actions
      .filter((a) => a.type === 'Shot')
      .map((a) => ({
        t: a.t,
        side: players.get(a.playerId).side,
        playerId: a.playerId,
        xg: a.stats?.xg ?? 0,
        goal: a.success,
        x: a.x,
        y: a.y,
      })),
    scoreAt(t) {
      const n = (side) => data.goals.filter((g) => g.side === side && g.t <= t).length;
      return { home: n('home'), away: n('away') };
    },
    clockAt(t) {
      const p = [...data.match.periods].reverse().find((q) => t >= q.start) ?? data.match.periods[0];
      const base = [0, 45, 90, 105][p.n - 1] * 60,
        end = [45, 90, 105, 120][p.n - 1] * 60,
        now = base + t - p.start;
      const text = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      return now >= end ? `${end / 60}+${text(now - end)}` : text(now);
    },
  };
}

/** Smooth heat values over the pitch. Divide by a fixed max so the map builds up as the match goes on. */
export function heatGrid(points, { cols = 60, rows = 40, spread = 5 } = {}) {
  const grid = new Float32Array(cols * rows);
  for (const p of points)
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const dx = ((c + 0.5) * 120) / cols - p.x,
          dy = ((r + 0.5) * 80) / rows - p.y;
        grid[r * cols + c] += (p.value ?? 1) * Math.exp(-(dx * dx + dy * dy) / (2 * spread * spread));
      }
  return { cols, rows, values: grid, max: grid.reduce((a, b) => Math.max(a, b), 0) };
}

/** The hottest the map gets in any stretch of this many seconds, so a short window has a fixed scale too. */
export const windowMax = (points, seconds) =>
  points.reduce((top, p) => Math.max(top, heatGrid(points.filter((q) => q.t <= p.t && q.t > p.t - seconds)).max), 0);

// ---------- Lining a video up with the match ----------
// A sync point says "at this second of the video, the match clock is at this time": { v, t }.
// One is enough for each half of a full recording. Highlights need one after each cut.

const HALF = [0, 45, 90, 105],
  LENGTH = [45, 45, 15, 15];

/** Reads a TV clock such as "12:34", "78" or "45+2:10" in the given half (0 or 1). Returns match time, or null. */
export function clockToTime(text, half, periods) {
  const m = /^\s*(\d{1,3})(?:\s*\+\s*(\d{1,2}))?(?::([0-5]\d))?\s*$/.exec(text),
    p = periods[half];
  if (!m || !p) return null;
  const t = p.start + (Number(m[1]) + Number(m[2] ?? 0) - HALF[half]) * 60 + Number(m[3] ?? 0);
  return t >= p.start && t <= p.end ? t : null;
}
const periodOf = (t, periods) => periods.findLast((p) => t >= p.start) ?? periods[0];

/** Match time for a moment in the video. */
export function videoToMatchTime(v, points, periods) {
  if (!points.length) return 0;
  const list = [...points].sort((a, b) => a.v - b.v),
    i = list.findLastIndex((p) => p.v <= v),
    from = list[i],
    next = list[i + 1];
  if (next) {
    // Before a sync point, count back to that half's kick-off, but not past an earlier point in the same half.
    const p = periodOf(next.t, periods),
      kickOff = next.v - (next.t - p.start);
    if (!from) return Math.max(p.start, next.t - (next.v - v));
    const firstHalfOver = from.v + periodOf(from.t, periods).end - from.t;
    if (periodOf(from.t, periods) !== p && kickOff >= firstHalfOver && v >= kickOff) return next.t - (next.v - v);
  }
  return Math.min(from.t + v - from.v, periodOf(from.t, periods).end);
}
/** Teams switch ends each half. Is the home team attacking left on film at time t, given which way they went first? Our map always has them attacking right. */
export const filmTurned = (t, periods, leftFirst) =>
  Boolean(leftFirst) !== (periods.indexOf(periodOf(t, periods)) % 2 === 1);
/** Where a match time is in the video, or null if the video does not show it. */
export function matchToVideoTime(t, points, periods, length = Infinity) {
  for (const p of [...points].sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))) {
    const v = p.v + t - p.t;
    if (v >= 0 && v <= length && Math.abs(videoToMatchTime(v, points, periods) - t) < 0.5) return v;
  }
  return null;
}
