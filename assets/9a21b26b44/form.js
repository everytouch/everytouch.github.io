// The team tracker's sums: a club's matches in date order, its runs, and how it ranked over any stretch.
// Results are known for every match. The other numbers only exist where a match has touch data, so any of them can be missing.
/**
 * digits: decimals to show per match. low: smaller is better. neutral: more is not better or worse. within: only fair inside one season.
 * Interceptions and pressures are left out on purpose. From late December 2015 the data has about 2.5 times as many
 * interceptions and 17% more pressures for every club, so comparing dates would show a recording change, not a team changing.
 * Clearances are steady within a season but fall by a third in seasons after 2016/17, for both sides of every match.
 */
export const TEAM_STATS = [
  { key: 'points', label: 'Points', group: 'Results', digits: 2 },
  { key: 'goals', label: 'Goals scored', group: 'Results', digits: 2 },
  { key: 'conceded', label: 'Goals conceded', group: 'Results', digits: 2, low: true },
  { key: 'difference', label: 'Goal difference', group: 'Results', digits: 2 },
  { key: 'xg', label: 'Expected goals', group: 'Attack', digits: 2 },
  { key: 'shots', label: 'Shots', group: 'Attack', digits: 1 },
  { key: 'shots_on_target', label: 'Shots on target', group: 'Attack', digits: 1 },
  { key: 'chances_created', label: 'Chances created', group: 'Attack', digits: 1 },
  { key: 'dribbles', label: 'Dribbles completed', group: 'Attack', digits: 1 },
  { key: 'corners', label: 'Corners', group: 'Attack', digits: 1 },
  { key: 'possession', label: 'Possession', group: 'On the ball', digits: 1, neutral: true, unit: '%' },
  { key: 'accuracy', label: 'Pass accuracy', group: 'On the ball', digits: 1, unit: '%' },
  { key: 'passes', label: 'Passes attempted', group: 'On the ball', digits: 0, neutral: true },
  { key: 'progressive_passes', label: 'Progressive passes', group: 'On the ball', digits: 1 },
  { key: 'passes_into_box', label: 'Passes into the box', group: 'On the ball', digits: 1 },
  { key: 'xga', label: 'Expected goals against', group: 'Defense', digits: 2, low: true },
  { key: 'shots_against', label: 'Shots against', group: 'Defense', digits: 1, low: true },
  { key: 'tackles', label: 'Tackles attempted', group: 'Defense', digits: 1, neutral: true },
  { key: 'clearances', label: 'Clearances', group: 'Defense', digits: 1, neutral: true, within: true },
  { key: 'fouls', label: 'Fouls committed', group: 'Defense', digits: 1, low: true },
];
/** The numbers stored for each side of each match. Everything else comes from the score or the other side. */
export const STORED = [
  'xg',
  'shots',
  'shots_on_target',
  'chances_created',
  'dribbles',
  'corners',
  'possession',
  'accuracy',
  'passes',
  'progressive_passes',
  'passes_into_box',
  'pressures',
  'tackles',
  'interceptions',
  'clearances',
  'fouls',
];

const RESULTS = new Set(TEAM_STATS.filter((s) => s.group === 'Results').map((s) => s.key)),
  made = new WeakMap();
/** One club's matches with a known date, oldest first. Kept, because ranking a club needs every other club's too. */
export function rowsFor(matches, team) {
  let kept = made.get(matches);
  if (!kept) made.set(matches, (kept = new Map()));
  if (!kept.has(team)) kept.set(team, work(matches, team));
  return kept.get(team);
}
function work(matches, team) {
  return matches
    .filter((m) => m.date)
    .filter((m) => m.homeShort === team || m.awayShort === team)
    .map((m) => {
      const home = m.homeShort === team,
        [f, a] = home ? [m.homeScore, m.awayScore] : [m.awayScore, m.homeScore],
        [mine, theirs] = home ? [m.homeStats, m.awayStats] : [m.awayStats, m.homeStats],
        of = (list, k) => list?.[STORED.indexOf(k)];
      const letter = m.awarded ? (m.awarded === team ? 'W' : 'L') : f > a ? 'W' : f < a ? 'L' : 'D',
        v = {
          points: { W: 3, D: 1, L: 0 }[letter],
          goals: f,
          conceded: a,
          difference: f - a,
          xga: of(theirs, 'xg'),
          shots_against: of(theirs, 'shots'),
        };
      STORED.forEach((k, i) => {
        v[k] = mine?.[i];
      });
      return {
        match: m,
        id: m.id,
        date: m.date,
        season: m.season,
        home,
        other: home ? m.awayShort : m.homeShort,
        manager: home ? m.homeManager : m.awayManager,
        f,
        a,
        letter,
        v,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
const ENOUGH = 0.6; // an average needs a number from at least this share of the matches
export const known = (rows, key) =>
  RESULTS.has(key) ? rows.length : rows.reduce((n, r) => n + (r.v[key] === undefined ? 0 : 1), 0);
export function mean(rows, key) {
  let n = 0,
    sum = 0;
  for (const r of rows)
    if (r.v[key] !== undefined) {
      n++;
      sum += r.v[key];
    }
  return n && n >= rows.length * ENOUGH ? sum / n : null;
}
export const record = (rows) =>
  rows.reduce(
    (n, r) => ({ ...n, [r.letter]: n[r.letter] + 1, f: n.f + r.f, a: n.a + r.a, points: n.points + r.v.points }),
    { W: 0, D: 0, L: 0, f: 0, a: 0, points: 0 },
  );

/** The average over the last n matches, at each match. The first n - 1 have none. */
export const rolling = (rows, key, n) =>
  rows.map((_, i) => (i + 1 < n ? null : mean(rows.slice(i + 1 - n, i + 1), key)));
/** The best (or worst) n matches in a row. Equal runs are split by goal difference, then the earlier one wins. */
export function bestRun(rows, stat, n, worst = false) {
  let best = null;
  const sign = (stat.low ? -1 : 1) * (worst ? -1 : 1),
    tie = worst ? -1 : 1;
  for (let from = 0; from + n <= rows.length; from++) {
    const part = rows.slice(from, from + n),
      value = mean(part, stat.key);
    if (value === null) continue;
    const score = value * sign,
      second = mean(part, 'difference') * tie;
    if (!best || score > best.score + 1e-9 || (Math.abs(score - best.score) < 1e-9 && second > best.second + 1e-9))
      best = { from, to: from + n - 1, value, score, second };
  }
  return best && { from: best.from, to: best.to, value: best.value };
}
/** The longest stretch of matches in a row that all pass a test. Null if there was none. */
export function longest(rows, test) {
  let best = null,
    from = 0;
  rows.forEach((r, i) => {
    if (!test(r)) from = i + 1;
    else if (!best || i - from > best.to - best.from) best = { from, to: i };
  });
  return best;
}
/** Where a club ranked for a stat between two dates, among clubs that played at least half as often. Clubs that share a value share a place. Null if the other clubs' numbers are not known. */
export function rankBetween(matches, teams, team, stat, start, end) {
  const inside = (t) => rowsFor(matches, t).filter((r) => r.date >= start && r.date <= end),
    own = inside(team),
    all = [],
    mine = mean(own, stat.key);
  if (mine === null) return null;
  for (const t of teams) {
    const rows = inside(t);
    if (!rows.length || rows.length < own.length / 2) continue;
    if (known(rows, stat.key) < rows.length * 0.8) return null;
    all.push(mean(rows, stat.key));
  }
  return { place: 1 + all.filter((v) => (stat.low ? v < mine - 1e-9 : v > mine + 1e-9)).length, of: all.length };
}
/** Every outfield player's totals over some matches, from one season's squad file or several. squad: { players, rows: [matchId, player index, minutes, ...totals] } */
export function squadBetween(squads, ids) {
  const wanted = new Set(ids),
    out = new Map();
  for (const squad of [squads].flat())
    for (const [id, i, minutes, ...totals] of squad.rows)
      if (wanted.has(id)) {
        const who = squad.players[i],
          p = out.get(who.id) ?? { ...who, apps: 0, minutes: 0, totals: totals.map(() => 0) };
        p.apps++;
        p.minutes += minutes;
        totals.forEach((v, j) => {
          p.totals[j] += v;
        });
        out.set(who.id, p);
      }
  return [...out.values()];
}
