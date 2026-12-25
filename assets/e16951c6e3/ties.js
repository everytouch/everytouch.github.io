// What the cup pages and the report on one tie share: matches grouped into ties, group tables, and the path back from the final.
import { slug } from './clubs.js';
import { esc, winnerOf } from './views.js';
export const GROUPED = /group stage|League phase/i;
export const anchor = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
/** The address of a report: the cup, the season, the round and the two clubs. Group games are listed one by one, home club first. */
export const tieId = (round, t) => `${anchor(round)}-${slug(t.a)}-v-${slug(t.b)}`;
export const tieURL = (key, round, t) => `/tie/?m=${key}-${tieId(round, t)}`;

/** Where a drawn tie was played again, so the last game decides: the FA Cup, the FA Youth Cup until its semi-finals, the League Cup until 1997, two rounds of the 1996/97 Coppa Italia, and one German tie whose first game did not count. */
const AGAIN = {
  'fa-cup': () => true,
  'fa-youth-cup': (s, r) => !/^(?:Semi-finals|Final)$/.test(r),
  'league-cup': (s, r) => s < '1997' && r !== 'Semi-finals',
  'coppa-italia': (s, r) => s === '1996-97' && /^Round of/.test(r),
  'dfb-pokal': (s, r) => s === '1993-94' && r === 'Third round',
};
export const isReplay = (cup, season, round, games) =>
  games.length > 1 && !games.some((m) => m.leg) && !!AGAIN[cup]?.(season, round);

/** All matches between the same two clubs in a round: one game, two legs, or a game and its replay. */
export function tiesOf(round, cup, season) {
  return [...Map.groupBy(round.matches, (m) => [m.homeShort, m.awayShort].sort().join('|')).values()].map((games) => {
    if (games.every((m) => m.leg)) games.sort((x, y) => x.leg - y.leg); // a leg without a date would come before one with a date
    const first = games[0],
      last = games.at(-1),
      a = first.homeShort,
      b = first.awayShort,
      through = games.find((m) => m.through)?.through ?? null,
      replay = isReplay(cup, season, round.name, games),
      decider = !replay && games.length === 3,
      known = games.every((m) => m.homeScore !== null),
      forA = (m, x = [m.homeScore, m.awayScore]) => (m.homeShort === a ? x : [x[1], x[0]]);
    const sum = !known
        ? [null, null]
        : replay || decider || games.length === 1
          ? forA(last)
          : games.map((m) => forA(m)).reduce(([p, q], [x, y]) => [p + x, q + y], [0, 0]),
      notes = [];
    if (replay) notes.push('replay');
    else if (decider) notes.push('in a play-off after two legs');
    else if (games.length > 1) notes.push('on aggregate');
    if (last.pens) {
      const p = forA(last, last.pens);
      notes.push(`${esc(p[0] > p[1] ? a : b)} won ${Math.max(...p)}–${Math.min(...p)} on penalties`);
    } else if (last.extra) notes.push('after extra time');
    const sure = !games.some((m) => /who was at home/.test(m.note ?? ''));
    if (sure && games.length === 2 && !replay && known && sum[0] === sum[1] && !last.pens && through) {
      const away = {
          [b]: games.reduce((n, m) => n + (m.awayShort === b ? m.awayScore : 0), 0),
          [a]: games.reduce((n, m) => n + (m.awayShort === a ? m.awayScore : 0), 0),
        },
        other = through === a ? b : a;
      if (away[through] > away[other]) notes.push(`${esc(through)} won on away goals`);
    }
    const [x, y] = last.pens ? forA(last, last.pens) : sum,
      ahead = x > y ? a : x < y ? b : null; // the better score, which a ruling can overturn
    if (known && through && (ahead ? ahead !== through : !notes.some((n) => / won /.test(n))))
      notes.push(`${esc(through)} went through`); // level without a word on how, or a ruling
    return { a, b, sum, games, through, ahead, notes, pens: last.pens ? forA(last, last.pens) : null };
  });
}

/** The knockout rounds as a tree, back from the final: each tie leads to the one its winner played next. Clubs can join late, so a slot may have no earlier tie. */
export function tree(rounds) {
  const top = rounds.at(-1).ties[0],
    found = [{ t: top, r: rounds.length - 1, next: null }],
    seen = new Set([top]); // the list grows while it is read
  for (const at of found)
    for (const name of [at.t.a, at.t.b])
      for (let r = at.r - 1; r >= 0; r--) {
        const t = rounds[r].ties.find((x) => x.a === name || x.b === name);
        if (!t) continue;
        if (t.through === name && !seen.has(t)) {
          seen.add(t);
          found.push({ t, r, next: at.t });
        }
        break;
      }
  return found;
}

// ---------- Groups ----------
const POINTS = (m, t, win) => (winnerOf(m) === t ? win : winnerOf(m) ? 0 : 1);
function tally(matches, teams, win = 3) {
  const rows = new Map(teams.map((t) => [t, { t, n: 0, w: 0, d: 0, l: 0, f: 0, a: 0, p: 0, af: 0, aw: 0 }]));
  for (const m of matches)
    for (const [t, f, a, home] of [
      [m.homeShort, m.homeScore, m.awayScore, true],
      [m.awayShort, m.awayScore, m.homeScore, false],
    ]) {
      const r = rows.get(t);
      if (!r || !rows.has(home ? m.awayShort : m.homeShort)) continue;
      const p = POINTS(m, t, win);
      r.n++;
      r.p += p;
      r.f += f;
      r.a += a;
      r[p === win ? 'w' : p ? 'd' : 'l']++;
      if (!home) {
        r.af += f;
        if (p === win) r.aw++;
      }
    }
  return rows;
}
const by =
  (...keys) =>
  (x, y) => {
    for (const k of keys) {
      const d = k(y) - k(x);
      if (d) return d;
    }
    return 0;
  };
export const gd = (r) => r.f - r.a;
/** Group order by UEFA's rules: points, then the games between the level clubs, then all games. Where clubs met only once, all games decide. A win was worth 2 points in European cups until 1995. The Coppa Italia looked at the game between level clubs first, even where they met once. */
export function groupTable(all, win = 3, direct = false) {
  const matches = all.filter((m) => m.homeScore !== null);
  const teams = [...new Set(matches.flatMap((m) => [m.homeShort, m.awayShort]))],
    rows = [...tally(matches, teams, win).values()],
    once = teams.length > 3 && matches.length < teams.length * (teams.length - 1);
  if (teams.length > 8)
    return rows.sort(
      by(
        (r) => r.p,
        gd,
        (r) => r.f,
        (r) => r.af,
        (r) => r.w,
        (r) => r.aw,
      ),
    );
  const settle = (level) => {
    if (level.length < 2) return level;
    if (once && !direct)
      return level.sort(
        by(
          gd,
          (r) => r.f,
          (r) => r.af,
          (r) => r.w,
        ),
      );
    const mini = tally(
        matches,
        level.map((r) => r.t),
        win,
      ),
      g = (f) => (r) => f(mini.get(r.t)),
      order = direct
        ? by(
            g((r) => r.p),
            g(gd),
          )
        : by(
            g((r) => r.p),
            g(gd),
            g((r) => r.f),
            g((r) => r.af),
          ),
      sorted = [...level].sort(order),
      parts = [];
    for (const r of sorted) parts.length && !order(parts.at(-1)[0], r) ? parts.at(-1).push(r) : parts.push([r]);
    return parts.length === 1
      ? sorted.sort(
          by(
            gd,
            (r) => r.f,
            (r) => r.af,
            (r) => r.w,
          ),
        )
      : parts.flatMap(settle);
  };
  return [...Map.groupBy(rows.sort(by((r) => r.p)), (r) => r.p).values()].flatMap(settle);
}
