// Pieces of page, as HTML text. The page builder uses them to make finished pages; the browser uses the same ones to update them.
import {
  REPLAYS,
  clubURL,
  color,
  leagueName,
  leagueURL,
  look,
  matchURL,
  playerURL,
  seasonURL,
  shirtSVG,
  teamURL,
  textOn,
  years,
} from './clubs.js';
export const esc = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Keeps a number with its unit, and the two halves of a score, on one line. Tags are left alone. */
export const joined = (html) =>
  html.replace(
    /(\d|<\/b>) (m|km|km\/h|m\/s|m\/s²|m²|kg|N|N\/kg|cm)(?![\p{L}\d/²])|(?<=\d)–(?=\d)|<[^>]*>/gu,
    (all, n, unit) => (unit ? `${n}\u00a0${unit}` : all === '–' ? '–\u2060' : all),
  );
export const day = (iso, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Date(`${iso}T12:00`).toLocaleDateString('en-US', options);
export const LONG = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
export const show = (n, stat, per90) =>
  (per90 || stat.decimals ? n.toFixed(per90 ? 2 : stat.decimals) : Math.round(n).toLocaleString('en-US')) +
  (stat.unit ? ` ${stat.unit}` : '');
export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
export const signed = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));
export const clubTag = (name, size) => `<span class="club">${shirtSVG(name, size)}${name}</span>`;
export const kit = (club) => {
  const [, a, b, pattern] = look(club);
  return { cls: `kit ${pattern}`, style: `--kit:${a};--trim:${b};--on:${textOn(a)}` };
};
/** Who won. Officials gave two French matches to one side, whatever the score was. */
export const winnerOf = (m) =>
  m.awarded ?? (m.homeScore > m.awayScore ? m.homeShort : m.awayScore > m.homeScore ? m.awayShort : null);
const won = (m, side) => winnerOf(m) === m[`${side}Short`];

// ---------- Where you are: the path of pages above this one ----------
export const trail = (steps) =>
  steps
    .map(([label, href], i) =>
      href && i < steps.length - 1 ? `<a href="${href}">${label}</a>` : `<span aria-current="page">${label}</span>`,
    )
    .join('');
/** The first steps of every path inside a league: all leagues, the league, the season. */
export const leagueSteps = (league, season) => [
  ['Leagues', '/leagues/'],
  [leagueName(league), leagueURL(league)],
  ...(season ? [[years(season), seasonURL(league, season)]] : []),
];

// ---------- One set of tabs for a team's season ----------
const TABS = [
  ['overview', 'Overview'],
  ['form', 'Form'],
  ['players', 'Players'],
  ['matches', 'Matches'],
];
export const teamTabs = () =>
  `<nav class="tabs" id="tabs" aria-label="About this team"><div>${TABS.map(([id, label], i) => `<a href="#${id}"${i ? '' : ' aria-current="page"'}>${label}</a>`).join('')}<a id="history-tab" href="/teams/">Other seasons</a></div></nav>`;

// ---------- The list of clubs ----------
export const clubCell = (t, note) =>
  `<a href="${clubURL(t)}">${shirtSVG(t, 24)}<span><b>${t}</b><small>${note}</small></span></a>`;
/** One league's clubs: this season's in order, then the ones from earlier seasons. older: [[club, its last season here], …] */
export const clubPanel = (l, season, now, older) =>
  `<section class="panel"><header><h2>${leagueName(l)}</h2><a class="note link" href="${leagueURL(l)}">Tables and seasons</a></header>${now.length ? `<div class="clubs">${now.map((t, i) => clubCell(t, `${ordinal(i + 1)} in ${years(season)}`)).join('')}</div>` : ''}${older.length ? `<details class="more-clubs"><summary><span class="link">${older.length} more ${older.length === 1 ? 'club' : 'clubs'} from earlier seasons</span></summary><div class="clubs">${older.map(([t, s]) => clubCell(t, `Last here in ${years(s)}`)).join('')}</div></details>` : ''}</section>`;

// ---------- Matches ----------
/** A green score marks a match with full stats (or a replay). */
export const fixture = (m) =>
  `<a href="${matchURL(m)}" class="fixture${m.id || m.open ? ' full' : ''}"${m.id || m.open ? ` title="${REPLAYS || m.open ? 'Has a replay' : 'Has full stats'}"` : ''}><span class="side${won(m, 'home') ? ' won' : ''}">${m.homeShort}${shirtSVG(m.homeShort)}</span><b>${m.homeScore} – ${m.awayScore}</b><span class="side${won(m, 'away') ? ' won' : ''}">${shirtSVG(m.awayShort)}${m.awayShort}</span></a>`;
export function fixtures(list) {
  const days = Map.groupBy(list, (m) => m.date);
  return [...days]
    .map(
      ([date, games]) =>
        `<section><h3>${date ? day(date, LONG) : 'Date not known'}</h3>${games.map(fixture).join('')}</section>`,
    )
    .join('');
}
export const resultOf = (m, club) => {
  const home = m.homeShort === club,
    [f, a] = home ? [m.homeScore, m.awayScore] : [m.awayScore, m.homeScore];
  return {
    home,
    f,
    a,
    other: home ? m.awayShort : m.homeShort,
    letter: winnerOf(m) === club ? 'W' : winnerOf(m) ? 'L' : 'D',
  };
};
const WORD = { W: 'Won', D: 'Drew', L: 'Lost' };
export const badge = (letter) => `<i class="badge ${letter}" title="${WORD[letter]}">${letter}</i>`;

// ---------- Tables ----------
const ZONES = {
  pr: 'Promoted',
  pp: 'Promotion play-offs',
  cl: 'Champions League',
  el: 'Europa or Conference League',
  po: 'Relegation play-off',
  r: 'Relegated',
};
/** Other parts of the world have cups of their own. */
const ABROAD = {
  usa: { cl: 'CONCACAF Champions Cup' },
  brazil: { cl: 'Copa Libertadores', el: 'Copa Sudamericana' },
  japan: { cl: 'AFC Champions League', el: 'AFC Champions League Two' },
  saudi: { cl: 'AFC Champions League', el: 'Another Asian or Arab cup' },
  australia: { pp: 'Finals series' },
};
export const zoneKey = (clubs, league) =>
  Object.keys(ZONES)
    .filter((z) => clubs.some((c) => c.zone === z))
    .map((z) => `<span><i class="zone ${z}"></i>${ABROAD[league]?.[z] ?? ZONES[z]}</span>`)
    .join('');
/** linked: whether the season has dated matches, so each club has a page about it. */
export const league = (clubs, season, linked = true) =>
  `<thead><tr><th scope="col"><span class="hidden">Position</span></th><th scope="col">Club</th><th scope="col">Played</th><th scope="col">W</th><th scope="col">D</th><th scope="col">L</th><th scope="col" class="goals">Goals</th><th scope="col"><abbr title="Goal difference">GD</abbr></th><th scope="col">Points</th>${clubs.some((c) => c.form) ? '<th scope="col" class="form">Last 5</th>' : ''}</tr></thead><tbody>${clubs.map((c, i) => `<tr data-club="${c.team}" class="${c.zone}"${c.adjust ? ` title="Includes ${signed(c.adjust)} points decided by the league"` : ''}><td>${i + 1}</td><th scope="row"><a href="${linked ? teamURL(c.team, season) : clubURL(c.team)}">${clubTag(c.team)}</a></th><td>${c.won + c.drawn + c.lost}</td><td>${c.won}</td><td>${c.drawn}</td><td>${c.lost}</td><td class="goals">${c.scored}–${c.conceded}</td><td>${signed(c.scored - c.conceded)}</td><td><b>${c.points}${c.adjust ? '*' : ''}</b></td>${clubs.some((x) => x.form) ? `<td class="form">${[...c.form].map(badge).join('')}</td>` : ''}</tr>`).join('')}</tbody>`;
/** linked: clubs have a page for this season. open: results have pages. */
export function grid(names, matches, season, linked = true, open = true) {
  const at = Map.groupBy(matches, (m) => `${m.homeShort}|${m.awayShort}`); // some leagues play each other more than twice
  return `<thead><tr><th scope="col"><span class="hidden">Home club</span></th>${names.map((n) => `<th scope="col"><abbr title="${n}">${look(n)[0]}</abbr></th>`).join('')}</tr></thead><tbody>${names
    .map(
      (home) =>
        `<tr><th scope="row"><a href="${linked ? teamURL(home, season) : clubURL(home)}">${clubTag(home, 18)}</a></th>${names
          .map((away) => {
            const games = at.get(`${home}|${away}`);
            if (!games) return '<td></td>';
            return `<td data-home="${home}" data-away="${away}">${games
              .map((m) => {
                const w = winnerOf(m),
                  label = `${home} ${m.homeScore}–${m.awayScore} ${away}`;
                if (!open)
                  return `<span title="${label}"${w ? ` style="background:${color(w)};color:${textOn(color(w))}"` : ''}>${m.homeScore}–${m.awayScore}</span>`;
                return `<a href="${matchURL(m)}" aria-label="${label}" title="${label}${m.date ? `, ${day(m.date)}` : ''}"${w ? ` style="background:${color(w)};color:${textOn(color(w))}"` : ''}>${m.homeScore}–${m.awayScore}</a>`;
              })
              .join('')}</td>`;
          })
          .join('')}</tr>`,
    )
    .join('')}</tbody>`;
}
/** What finishing in a place means under a league's rules: pr up, pp play-offs, cl Champions League, po relegation play-off, r down. */
export const zoneAt = (place, n, r) =>
  place > n - r.down
    ? 'r'
    : place === r.last
      ? 'po'
      : r.up
        ? place <= r.up
          ? 'pr'
          : place <= r.off
            ? 'pp'
            : ''
        : place <= r.cup
          ? 'cl'
          : '';
/** One square for each place in the table, brighter the more often the club ends there. places: [0.42, 0.2, …] from first to last. */
export function strip(places, rules) {
  const n = places.length,
    top = places.indexOf(Math.max(...places)) + 1;
  let sum = 0,
    low = 0,
    high = 0;
  places.forEach((p, i) => {
    sum += p;
    if (!low && sum >= 0.1) low = i + 1;
    if (!high && sum >= 0.9) high = i + 1;
  });
  return `<span class="finish" role="img" aria-label="Most often ${ordinal(top)}${low === high ? '' : `. Between ${ordinal(low)} and ${ordinal(high)} in 8 of 10 endings`}">${places.map((p, i) => `<i class="${zoneAt(i + 1, n, rules)}"${p >= 0.0005 ? ` style="--p:${Math.min(1, (p / 0.3) ** 0.65).toFixed(2)}" data-p="${p}"` : ''}></i>`).join('')}</span>`;
}
export function leader(stat, i, players, key) {
  const [first, ...rest] = [...players].sort((a, b) => b.totals[i] - a.totals[i] || a.minutes - b.minutes).slice(0, 5),
    k = kit(first.teams[0]),
    href = (p) => `${playerURL(p)}?season=${key}&amp;stat=${stat.key}`;
  return `<section class="leader"><header><h3>${stat.label}</h3><a href="/players/?season=${key}&amp;stat=${stat.key}" aria-label="See all players by ${stat.label.toLowerCase()}">See all</a></header><a class="${k.cls} first" style="${k.style}" href="${href(first)}"><span><b>${esc(first.name)}</b>${first.teams[0]}</span><strong>${show(first.totals[i], stat)}</strong></a><ol start="2">${rest.map((p) => `<li><a href="${href(p)}">${shirtSVG(p.teams[0])}<span>${esc(p.name)}</span><b>${show(p.totals[i], stat)}</b></a></li>`).join('')}</ol></section>`;
}

// ---------- Player table: a list of players, ranked on one stat ----------
export function playerTable(
  stats,
  players,
  { group, sort, per90 = false, limit = Infinity, club = true, season = '' },
) {
  const at = (k) => stats.findIndex((s) => s.key === k),
    value = (p, k) => (per90 ? (p.totals[at(k)] / p.minutes) * 90 : p.totals[at(k)]),
    cols = stats.filter((s) => s.group === group);
  const list = [...players].sort((a, b) => value(b, sort) - value(a, sort) || a.minutes - b.minutes),
    top = Math.max(...list.map((p) => value(p, sort)), 0.001),
    // On a phone the number they are ranked by comes straight after the name, so it is never off the screen.
    chosen = stats[at(sort)];
  return `<thead><tr><th scope="col"><span class="hidden">Rank</span></th><th scope="col">Player</th>${club ? '<th scope="col" class="roomy">Club</th>' : ''}<th scope="col" class="lead" aria-sort="descending">${chosen.label}</th><th scope="col">Apps</th><th scope="col">Mins</th>${cols.map((s) => `<th scope="col" title="${esc(s.help)}" aria-sort="${s.key === sort ? 'descending' : 'none'}"><button data-sort="${s.key}">${s.label}</button></th>`).join('')}</tr></thead><tbody>${list
    .slice(0, limit)
    .map(
      (p, i) =>
        `<tr><td>${i + 1}</td><th scope="row"><a href="${playerURL(p)}?${season ? `season=${season}&amp;` : ''}stat=${sort}">${esc(p.name)}</a>${club ? `<small class="under">${p.teams.join(', ')}</small>` : ''}</th>${club ? `<td class="roomy">${clubTag(p.teams[0])}${p.teams.length > 1 ? ` and ${p.teams.slice(1).join(', ')}` : ''}</td>` : ''}<td class="lead">${show(value(p, sort), chosen, per90)}</td><td>${p.apps}</td><td>${p.minutes.toLocaleString('en-US')}</td>${cols.map((s) => `<td${s.key === sort ? ` class="sorted" style="--w:${((value(p, sort) / top) * 100).toFixed(1)}%"` : ''}>${show(value(p, s.key), s, per90)}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody>`;
}
/** Every stat a player has: total, per 90 and, for regulars in a complete season, where that ranks. */
export const playerStats = (stats, s, chosen = stats[0].key) =>
  stats
    .map((x, i) => {
      const pct = s.pct?.[i];
      return `<tr data-stat="${x.key}" title="${esc(x.help)}"${x.key === chosen ? ' class="on"' : ''}><th scope="row"><button type="button">${x.label}</button></th><td>${show(s.totals[i], x)}</td><td>${show((s.totals[i] / s.minutes) * 90, x, true)}</td><td${pct == null ? '' : ` style="--w:${pct}%"`}>${pct ?? '–'}</td></tr>`;
    })
    .join('');
const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
export const playerFacts = (stats, s) => {
  const at = (k) => stats.findIndex((x) => x.key === k);
  return (
    fact(s.apps === 1 ? 'Appearance' : 'Appearances', s.apps) +
    fact('Minutes', s.minutes.toLocaleString('en-US')) +
    (s.line === 'Defender'
      ? ['tackles', 'interceptions', 'goals']
      : ['goals', 'assists', s.line === 'Forward' ? 'xg' : 'chances_created']
    )
      .map((k) => fact(stats[at(k)].label, show(s.totals[at(k)], stats[at(k)])))
      .join('')
  );
};
/** All of a player's seasons added together. */
export function allSeasons(p) {
  const minutes = (key) => {
    const n = new Map();
    for (const s of p.seasons) for (const v of [s[key]].flat()) n.set(v, (n.get(v) ?? 0) + s.minutes);
    return [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
  };
  return {
    key: 'all',
    number: null,
    teams: minutes('teams'),
    position: minutes('position')[0],
    line: minutes('line')[0],
    apps: p.seasons.reduce((n, s) => n + s.apps, 0),
    minutes: p.seasons.reduce((n, s) => n + s.minutes, 0),
    totals: p.seasons[0].totals.map((_, i) => p.seasons.reduce((n, s) => n + s.totals[i], 0)),
  };
}
/** One player's matches, one by one, for one stat. */
export function playerLog(p, stat, i) {
  const most = Math.max(...p.matches.map((m) => m.totals[i]), 0.001);
  return `<thead><tr><th scope="col">Date</th><th scope="col">Match</th><th scope="col">Result</th><th scope="col">Mins</th><th scope="col">${stat.label}</th></tr></thead><tbody>${p.matches
    .map((m) => {
      const r = resultOf(m, m.team);
      return `<tr><td>${day(m.date)}</td><td><a href="${matchURL(m)}${REPLAYS ? `?player=${p.id}&amp;stat=${stat.key}` : ''}">${clubTag(r.other)} ${r.home ? 'at home' : 'away'}</a></td><td>${badge(r.letter)} ${r.f}–${r.a}</td><td>${m.minutes}</td><td class="sorted" style="--w:${((m.totals[i] / most) * 100).toFixed(1)}%">${show(m.totals[i], stat)}</td></tr>`;
    })
    .join('')}</tbody>`;
}
