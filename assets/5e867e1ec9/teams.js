// One team: overview, form, players and matches. Pick a club and a season (or all of them); the Form tab can also pick a stretch of matches, and every tab follows it.
import {
  $,
  LEAGUES,
  LEAGUE_ORDER,
  clubURL,
  copyLink,
  fullName,
  getJSON,
  h,
  leagueName,
  lineColor,
  loadLeague,
  matchColors,
  matchURL,
  param,
  playerURL,
  seasonOf,
  setParams,
  show,
  slug,
  sorry,
  whereabouts,
  years,
} from './site.js';
import { whose } from './clubs.js';
import { badge, clubTag, day, esc, kit, leagueSteps, ordinal, playerTable, trail } from './views.js';
import {
  TEAM_STATS,
  bestRun,
  known,
  longest,
  mean,
  rankBetween,
  record,
  rolling,
  rowsFor,
  squadBetween,
} from './form.js';
import { amount, createTeamChart } from './teamchart.js';

const reveal = () => {
    for (const n of document.querySelectorAll('.late')) n.classList.remove('late');
  },
  fail = () => {
    sorry($('chart'));
    reveal();
    throw new Error('no data');
  },
  [coverage, playerStats, WHERE] = await Promise.all([
    getJSON('data/coverage.json'),
    getJSON('data/stats.json'),
    whereabouts(),
  ]).catch(fail);
// Every season a club has dated matches for, newest first: [{ league, season }]. Clubs go up and down, so the league depends on the season.
const seasonsOf = (team) =>
  WHERE.clubs
    .get(team)
    .flatMap(({ league, from, to }) =>
      Array.from({ length: to - from + 1 }, (_, i) => ({ league, season: seasonOf(league, to - i) })),
    )
    .filter((x) => !WHERE.undated[x.league]?.includes(x.season));
const CLUBS_BY_LEAGUE = Map.groupBy(
  [...WHERE.clubs.keys()].filter((c) => seasonsOf(c).length),
  (c) => WHERE.clubs.get(c)[0].league,
);
/** The league to add up when nothing says which: one of the big five if the club has been there, otherwise where it played most. */
const mainLeague = (team) => {
  const n = Map.groupBy(seasonsOf(team), (x) => x.league);
  return [...n.keys()].find((l) => LEAGUES[l]) ?? [...n].sort((a, b) => b[1].length - a[1].length)[0][0];
};
const leagueOf = (team, period) =>
    period.startsWith('all')
      ? period.split(':')[1] || mainLeague(team)
      : seasonsOf(team).find((x) => x.season === period)?.league,
  covered = (league, season) => coverage.find((c) => c.key === `${league}-${season}`);
const saved = (() => {
    try {
      return localStorage.getItem('team');
    } catch {
      return null;
    }
  })(),
  isClub = (t) => WHERE.clubs.has(t) && seasonsOf(t).length > 0,
  statOf = (k) => TEAM_STATS.find((s) => s.key === k),
  SIZES = [3, 5, 10, 38],
  asked = Number(param('run'));
const state = {
  team: [param('club'), saved, 'Leicester'].find(isClub),
  period: param('season') ?? '',
  stat: statOf(param('stat')) ?? TEAM_STATS[0],
  n: SIZES.includes(asked) ? asked : param('season')?.startsWith('all') ? 38 : 10,
  rival: isClub(param('vs')) ? param('vs') : '',
  from: 0,
  to: 0,
  group: 'Shooting',
  sort: 'goals',
  per90: false,
};
let matches = [],
  clubs = [],
  rows = [],
  other = null,
  turn = 0;
const many = () => state.period.startsWith('all'),
  date = (iso) => day(iso, many() ? undefined : { month: 'short', day: 'numeric' }),
  span = (a, b) => (a === b ? date(rows[a].date) : `${date(rows[a].date)} to ${date(rows[b].date)}`),
  count = (n, word) => `${n} ${word}${n === 1 ? '' : word === 'match' ? 'es' : 's'}`;
const lists = LEAGUE_ORDER.filter((l) => CLUBS_BY_LEAGUE.has(l))
  .map(
    (l) =>
      `<optgroup label="${leagueName(l)}">${CLUBS_BY_LEAGUE.get(l)
        .map((t) => `<option value="${esc(t)}">${t}</option>`)
        .join('')}</optgroup>`,
  )
  .join('');
$('club').innerHTML = lists;
$('rival').insertAdjacentHTML('beforeend', lists);
const chart = createTeamChart($('chart'), (from, to, done) => choose(from, to, done));

// ---------- Loading: one league at a time, with the extra numbers for the matches that have them ----------
const periods = new Map();
function loadPeriod(league, period) {
  const key = `${league} ${period}`;
  if (!periods.has(key))
    periods.set(
      key,
      (async () => {
        const all = (await loadLeague(league)).filter((m) => period.startsWith('all') || m.season === period),
          files = await Promise.all(
            [...new Set(all.map((m) => m.season))]
              .filter((s) => covered(league, s))
              .map((s) => getJSON(`data/stats/${league}-${s}.json`)),
          ),
          extra = Object.assign({}, ...files);
        return all.map((m) => {
          const x = extra[m.id];
          return x ? { ...m, homeStats: x[0], awayStats: x[1], homeManager: x[2], awayManager: x[3] } : m;
        });
      })().catch((e) => {
        periods.delete(key);
        throw e;
      }),
    );
  return periods.get(key);
}

// ---------- The stretch of matches ----------
/** Buttons for stretches worth looking at. */
function presets() {
  const out = [[many() ? 'All matches' : 'Whole season', 0, rows.length - 1]],
    run = (label, r) => {
      if (r) out.push([label, r.from, r.to]);
    };
  run(`Best ${state.n}`, bestRun(rows, state.stat, state.n));
  run(`Worst ${state.n}`, bestRun(rows, state.stat, state.n, true));
  if (many()) {
    const list = seasons()
      .filter((s) => s.v !== null)
      .sort((a, b) => (a.v - b.v) * (state.stat.low ? 1 : -1));
    if (list.length > 1) {
      run(`Best season (${years(list[0].season)})`, list[0]);
      run(`Worst season (${years(list.at(-1).season)})`, list.at(-1));
    }
  } else {
    const bosses = [
      ...Map.groupBy(
        rows.map((r, i) => ({ ...r, i })),
        (r) => r.manager,
      ),
    ];
    if (bosses.length > 1 && bosses.every(([name]) => name))
      for (const [name, list] of bosses)
        if (list.at(-1).i - list[0].i + 1 === list.length)
          out.push([`${name}${list.length === 1 ? ' (1 match)' : ''}`, list[0].i, list.at(-1).i]);
  }
  return out;
}
const seasons = () =>
  [
    ...Map.groupBy(
      rows.map((r, i) => i),
      (i) => rows[i].season,
    ),
  ].map(([season, list]) => ({
    season,
    from: list[0],
    to: list.at(-1),
    v: mean(rows.slice(list[0], list.at(-1) + 1), state.stat.key),
  }));
function runs() {
  const out = [],
    add = (label, r, value) => {
      if (r) out.push([label, value ?? count(r.to - r.from + 1, 'match'), r]);
    },
    s = state.stat,
    best = bestRun(rows, s, state.n),
    worst = bestRun(rows, s, state.n, true);
  add(`Best ${state.n} for ${s.label.toLowerCase()}`, best, amount(best?.value ?? null, s));
  add(`Worst ${state.n} for ${s.label.toLowerCase()}`, worst, amount(worst?.value ?? null, s));
  add(
    'Longest winning run',
    longest(rows, (r) => r.letter === 'W'),
  );
  add(
    'Longest unbeaten run',
    longest(rows, (r) => r.letter !== 'L'),
  );
  add(
    'Longest run without a win',
    longest(rows, (r) => r.letter !== 'W'),
  );
  add(
    'Longest run without conceding',
    longest(rows, (r) => r.a === 0),
  );
  add(
    'Longest scoring run',
    longest(rows, (r) => r.f > 0),
  );
  for (const [label, sign] of [
    ['Biggest win', 1],
    ['Biggest defeat', -1],
  ]) {
    const i = rows.reduce((b, r, j) => ((r.f - r.a) * sign > (rows[b].f - rows[b].a) * sign ? j : b), 0),
      r = rows[i];
    if ((r.f - r.a) * sign > 0) add(label, { from: i, to: i }, `${r.f}–${r.a} ${r.home ? 'v' : 'at'} ${r.other}`);
  }
  return out;
}
function choose(from, to, done = true) {
  state.from = from;
  state.to = to;
  drawChart();
  band();
  if (done) details();
}

// ---------- Drawing ----------
// ---------- Tabs ----------
const VIEWS = ['overview', 'form', 'players', 'matches'],
  view = () => (VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview');
function openTab() {
  const now = view();
  for (const v of VIEWS) $(`${v}-view`).hidden = v !== now;
  for (const a of $('tabs').querySelectorAll('a[href^="#"]')) {
    if (a.hash === `#${now}`) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (rows.length) {
    showing();
    if (now === 'form') drawChart();
  }
}
/** Says so whenever the page is about part of a season, and offers the way back. */
function showing() {
  const part = state.to - state.from + 1 < rows.length;
  $('showing').hidden = !part || view() === 'form';
  $('showingText').textContent = `Showing ${span(state.from, state.to)}, ${count(state.to - state.from + 1, 'match')}.`;
  $('whole').textContent = many() ? 'Show all seasons' : 'Show the whole season';
}

function band() {
  const part = rows.slice(state.from, state.to + 1),
    n = record(part),
    k = kit(state.team),
    box = $('team');
  box.className = `slab ${k.cls}`;
  box.style.cssText = k.style;
  $('teamName').textContent = fullName(state.team);
  $('teamLine').textContent =
    `${leagueName(leagueOf(state.team, state.period))} ${many() ? 'since 2010' : years(state.period)}, ${part.length === rows.length ? count(part.length, 'match') : `${span(state.from, state.to)} (${count(part.length, 'match')})`}.`;
  showing();
  for (const [id, x] of [
    ['won', n.W],
    ['drawn', n.D],
    ['lost', n.L],
    ['goals', `${n.f.toLocaleString('en-US')}–${n.a.toLocaleString('en-US')}`],
    ['points', n.points.toLocaleString('en-US')],
  ])
    $(id).textContent = x;
}
function drawChart() {
  const s = state.stat,
    everyone = clubs.flatMap((t) => rowsFor(matches, t));
  let rival = null;
  if (other && state.rival) {
    const theirs = rowsFor(other, state.rival),
      line = rolling(theirs, s.key, state.n);
    let i = -1;
    rival = {
      team: state.rival,
      color: matchColors(state.team, state.rival, lineColor)[1],
      line: rows.map((r) => {
        while (theirs[i + 1]?.date <= r.date) i++;
        return i >= 0 && theirs[i].season === r.season ? line[i] : null;
      }),
    };
  }
  chart.show({
    rows,
    stat: s,
    from: state.from,
    to: state.to,
    team: state.team,
    line: rolling(rows, s.key, state.n),
    rival,
    league: known(everyone, s.key) >= everyone.length * 0.8 ? mean(everyone, s.key) : null,
  });
  $('from').value = state.from;
  $('to').value = state.to;
  for (const b of $('presets').children)
    b.setAttribute('aria-pressed', Number(b.dataset.from) === state.from && Number(b.dataset.to) === state.to);
}
const LONGEST_LIST = 60;
let all = false;
function details() {
  const part = rows.slice(state.from, state.to + 1),
    rest = rows.filter((_, i) => i < state.from || i > state.to),
    a = part[0].date,
    b = part.at(-1).date,
    whole = !rest.length,
    have = known(part, 'xg');
  $('changeNote').textContent =
    `${whole ? 'Per match. Pick a spell, or drag across the chart, to compare it with the rest.' : `Per match, ${span(state.from, state.to)}, against ${whose(state.team)} other ${count(rest.length, 'match')}.`}${have === part.length ? '' : have ? ` Only ${have} of these ${part.length} matches have more than a score.` : ' These matches have scores only.'}`;
  $('change').tBodies[0].innerHTML = TEAM_STATS.filter((s) => usable(s))
    .map((s) => {
      const x = mean(part, s.key),
        y = mean(rest, s.key);
      if (x === null && y === null) return '';
      const gap = y === null || x === null ? 0 : x - y,
        small = Math.abs(gap) < 0.5 * 10 ** -s.digits,
        good = gap > 0 !== !!s.low;
      return `<tr class="${s.key === state.stat.key ? 'on' : ''}"><th scope="row"><button type="button" data-stat="${s.key}">${s.label}</button></th><td>${amount(x, s)}</td><td>${amount(y, s)}</td><td class="${small || whole || s.neutral ? '' : good ? 'up' : 'dropped'}">${y === null || small ? '–' : `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(s.digits)}`}</td></tr>`;
    })
    .join('');
  $('runs').tBodies[0].innerHTML = runs()
    .map(
      ([label, value, r]) =>
        `<tr class="${r.from === state.from && r.to === state.to ? 'on' : ''}"><th scope="row"><button type="button" data-from="${r.from}" data-to="${r.to}">${label}</button></th><td>${value}</td><td>${span(r.from, r.to)}</td></tr>`,
    )
    .join('');
  overview(part, a, b);
  games(part);
  setParams({
    club: state.team,
    season: state.period,
    stat: state.stat.key === 'points' ? '' : state.stat.key,
    run: state.n === (many() ? 38 : 10) ? '' : state.n,
    vs: state.rival,
    from: rest.length ? a : '',
    to: rest.length ? b : '',
  });
  people();
}
/** How the club ranked on everything, and what that says about it. */
function overview(part, a, b) {
  const everyone = clubs.flatMap((t) => rowsFor(matches, t)).filter((r) => r.date >= a && r.date <= b),
    list = TEAM_STATS.filter(usable)
      .map((s) => ({
        s,
        v: mean(part, s.key),
        avg: known(everyone, s.key) >= everyone.length * 0.8 ? mean(everyone, s.key) : null,
        rank: rankBetween(matches, clubs, state.team, s, a, b),
      }))
      .filter((x) => x.v !== null);
  $('ranksNote').textContent =
    `Average per match${list.some((x) => x.rank) ? `, ranked against the ${Math.max(...list.map((x) => x.rank?.of ?? 0))} clubs in the league` : ''}. ${list.length > 4 ? 'A longer bar is a better rank.' : rich().length ? 'Only results are free for this season. Seasons under “Full stats” have shots, passing and defending too.' : 'Only results are free here, so there are no shots, passes or tackles.'}`;
  $('ranks').tBodies[0].innerHTML = [...Map.groupBy(list, (x) => x.s.group)]
    .map(
      ([g, items]) =>
        `<tr class="group"><th scope="rowgroup" colspan="4">${g}</th></tr>${items.map(({ s, v, avg, rank }) => `<tr><th scope="row"><button type="button" data-stat="${s.key}">${s.label}</button></th><td><b>${amount(v, s)}</b></td><td>${amount(avg, s)}</td><td${rank ? ` style="--w:${(((rank.of - rank.place + 1) / rank.of) * 100).toFixed(0)}%"${s.neutral ? ' class="plain"' : ''}>${ordinal(rank.place)}` : '>–'}</td></tr>`).join('')}`,
    )
    .join('');
  const ranked = list
      .filter((x) => x.rank && !x.s.neutral && x.s.key !== 'difference')
      .sort((x, y) => x.rank.place - y.rank.place),
    say = (l) => l.map((x) => `${x.s.label.toLowerCase()} (${ordinal(x.rank.place)})`).join(', '),
    facts = [],
    half = (ranked[0]?.rank.of ?? 0) / 2,
    top = ranked.filter((x) => x.rank.place <= half).slice(0, 3),
    low = ranked
      .filter((x) => x.rank.place > half)
      .slice(-3)
      .reverse();
  if (top.length) facts.push(['Strongest at', `${say(top)}.`]);
  if (low.length) facts.push(['Weakest at', `${say(low)}.`]);
  const home = part.filter((r) => r.home),
    away = part.filter((r) => !r.home),
    pts = (l) => mean(l, 'points').toFixed(2);
  if (home.length && away.length)
    facts.push(['Home and away', `${pts(home)} points a match at home, ${pts(away)} away.`]);
  const streak = (label, test) => {
    const r = longest(part, test);
    if (r && r.to > r.from)
      facts.push([
        label,
        `${count(r.to - r.from + 1, 'match')}, ${part[r.from].date === part[r.to].date ? date(part[r.from].date) : `${date(part[r.from].date)} to ${date(part[r.to].date)}`}.`,
      ]);
  };
  streak('Longest winning run', (r) => r.letter === 'W');
  streak('Longest run without a win', (r) => r.letter !== 'W');
  $('short').innerHTML =
    `<dl class="short">${facts.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`;
}
function games(part) {
  const listed = all ? part : part.slice(-LONGEST_LIST),
    one = { ...state.stat, digits: ['xg', 'xga'].includes(state.stat.key) ? 2 : state.stat.unit ? 1 : 0 };
  $('gamesHead').textContent = state.stat.label;
  $('gamesTitle').textContent =
    part.length === 1
      ? 'The match'
      : listed.length < part.length
        ? `The last ${listed.length} of ${part.length} matches`
        : `The ${part.length} matches`;
  $('moreGames').parentNode.hidden = listed.length === part.length;
  $('moreGames').textContent = `Show all ${part.length}`;
  $('games').tBodies[0].innerHTML = listed
    .map(
      (r) =>
        `<tr><td>${date(r.date)}</td><th scope="row"><a href="${matchURL(r.match)}">${clubTag(r.other)} ${r.home ? 'at home' : 'away'}</a></th><td>${badge(r.letter)} ${r.f}–${r.a}</td><td>${amount(r.v[state.stat.key] ?? null, one)}</td></tr>`,
    )
    .join('');
}
// ---------- Players: only where matches have touch data ----------
const STARS = ['goals', 'assists', 'chances_created', 'dribbles', 'touches', 'tackles_won', 'clearances'],
  squads = new Map();
async function people() {
  const mine = ++turn,
    part = rows.slice(state.from, state.to + 1),
    league = leagueOf(state.team, state.period),
    keys = [...new Set(part.map((r) => r.season))]
      .filter((s) => {
        const c = covered(league, s);
        return c && (c.full || c.club === state.team);
      })
      .map((s) => `${league}-${s}-${slug(state.team)}`);
  $('starsPanel').hidden = $('squadPanel').hidden = !keys.length;
  $('noPlayers').hidden = !!keys.length;
  $('noPlayers').textContent = rich().length
    ? 'There is no free player data for this season. In the Season list above, seasons under “Full stats” have it.'
    : `There is no free player data for ${state.team} here.`;
  if (!keys.length) return;
  const files = await Promise.all(
    keys.map((k) => {
      if (!squads.has(k)) squads.set(k, getJSON(`data/squads/${k}.json`));
      return squads.get(k);
    }),
  ).catch(() => {
    squads.clear();
    return null;
  });
  if (mine !== turn) return;
  if (!files) {
    sorry($('squadNote'));
    return;
  }
  const ids = part.map((r) => r.id).filter(Boolean),
    list = squadBetween(files, ids),
    index = (k) => playerStats.findIndex((s) => s.key === k),
    season = keys.length === 1 ? keys[0].slice(0, league.length + 8) : '',
    link = (p, k) => `${playerURL(p)}?${season ? `season=${season}&amp;` : 'season=all&amp;'}stat=${k}`;
  $('stars').tBodies[0].innerHTML = STARS.map((k) => {
    const i = index(k),
      s = playerStats[i],
      best = Math.max(...list.map((p) => p.totals[i])),
      who = list.filter((p) => p.totals[i] === best).sort((p, q) => p.minutes - q.minutes);
    return `<tr><th scope="row">${s.label}</th><td>${
      best
        ? `${who
            .slice(0, 2)
            .map((p) => `<a href="${link(p, k)}">${esc(p.name)}</a>`)
            .join(', ')}${who.length > 2 ? ` and ${who.length - 2} more` : ''}`
        : 'Nobody'
    }</td><td>${best ? show(best, s) : '–'}</td></tr>`;
  }).join('');
  $('squadNote').textContent =
    `${count(list.length, 'outfield player')} used, ${span(state.from, state.to)}.${ids.length < part.length ? ` Player numbers cover ${ids.length} of these ${part.length} matches.` : ''} Choose a column to rank by it.`;
  $('squad').innerHTML = playerTable(playerStats, list, {
    group: state.group,
    sort: state.sort,
    per90: state.per90,
    club: false,
    season: season || 'all',
  });
}

// ---------- Controls ----------
/** Seasons of this club with touch data. */
const rich = (team = state.team) =>
  seasonsOf(team).filter(({ league, season }) => {
    const c = covered(league, season);
    return c?.full || c?.club === team;
  });
const usable = (s) => !(s.within && many()) && known(rows, s.key) > 0;
let loading = 0;
/** Loads whatever the choices need, then draws. keep: dates to select again, if the club has matches then. */
async function load(keep) {
  const mine = ++loading,
    here = seasonsOf(state.team),
    full = rich(),
    has = (s) => here.some((x) => x.season === s);
  let league;
  $('team').setAttribute('aria-busy', 'true');
  try {
    // "all" adds up the club's main league, "all:championship" another one. Only leagues with two seasons or more can be added up.
    const sums = [...Map.groupBy(here, (x) => x.league)].filter(([, l]) => l.length > 1).map(([l]) => l),
      home = mainLeague(state.team),
      sum = (l) => (l === home ? 'all' : `all:${l}`);
    if (many() && !sums.map(sum).includes(state.period)) state.period = '';
    if (!many() && !has(state.period)) {
      const from = keep?.[0];
      state.period =
        (from && here.find((x) => from >= `${x.season.slice(0, 4)}-07-15`)?.season) ||
        full[0]?.season ||
        here[0].season;
    }
    league = leagueOf(state.team, state.period);
    const several = new Set(here.map((x) => x.league)).size > 1,
      choices = (list) => list.map((x) => `<option value="${x.season}">${years(x.season)}</option>`).join(''),
      basic = here.filter((x) => !full.some((f) => f.season === x.season));
    $('season').innerHTML =
      `${full.length ? `<optgroup label="Full stats">${choices(full)}</optgroup>` : ''}${[...Map.groupBy(basic, (x) => x.league)].map(([l, list]) => `<optgroup label="${several ? `${leagueName(l)}${full.length ? ', results only' : ''}` : 'Results only'}">${choices(list)}</optgroup>`).join('')}${sums.length ? `<optgroup label="Together">${sums.map((l) => `<option value="${sum(l)}">${several ? `All ${leagueName(l)} seasons` : 'All seasons'}</option>`).join('')}</optgroup>` : ''}`;
    $('season').value = state.period;
    const next = await loadPeriod(league, state.period),
      against = state.rival && state.rival !== state.team ? leagueOf(state.rival, many() ? 'all' : state.period) : null,
      theirs = against ? (against === league ? next : await loadPeriod(against, many() ? 'all' : state.period)) : null;
    if (mine !== loading) return;
    matches = next;
    other = theirs;
  } catch {
    fail();
  }
  $('team').removeAttribute('aria-busy');
  clubs = [...new Set(matches.map((m) => m.homeShort))];
  rows = rowsFor(matches, state.team);
  all = false;
  if (!usable(state.stat)) state.stat = TEAM_STATS[0];
  if (state.n === 38 && !many()) state.n = 10;
  $('club').value = state.team;
  $('history-tab').href = clubURL(state.team);
  $('trail').firstElementChild.innerHTML = trail(
    many()
      ? [['Leagues', '/leagues/'], ['Clubs', '/teams/'], [state.team, clubURL(state.team)], ['All seasons']]
      : [...leagueSteps(league, state.period), [state.team]],
  );
  document.title = `${fullName(state.team)}: ${document.title.split(': ').at(-1)}`;
  try {
    localStorage.setItem('team', state.team);
  } catch {
    /* private browsing */
  }
  $('from').innerHTML = $('to').innerHTML = [
    ...Map.groupBy(
      rows.map((r, i) => i),
      (i) => rows[i].season,
    ),
  ]
    .map(([s, list]) => {
      const o = list
        .map(
          (i) => `<option value="${i}">${date(rows[i].date)}, ${rows[i].home ? 'v' : 'at'} ${rows[i].other}</option>`,
        )
        .join('');
      return many() ? `<optgroup label="${years(s)}">${o}</optgroup>` : o;
    })
    .join('');
  for (const o of $('rival').querySelectorAll('option')) o.disabled = o.value === state.team;
  if (state.rival === state.team) state.rival = '';
  $('rival').value = state.rival;
  for (const o of $('stat').querySelectorAll('option')) o.disabled = !usable(statOf(o.value));
  $('stat').value = state.stat.key;
  for (const r of document.querySelectorAll('[name=run]')) {
    r.checked = Number(r.value) === state.n;
    if (r.value === '38') r.closest('label').hidden = !many();
  }
  const lost = matches.filter((m) => !m.date && (m.homeShort === state.team || m.awayShort === state.team)).length;
  $('undated').hidden = !lost;
  $('undated').textContent = `${count(lost, 'match')} left out, because no free source gives the date.`;
  title();
  setPresets();
  const a = keep ? rows.findIndex((r) => r.date >= keep[0]) : -1,
    b = keep ? rows.findLastIndex((r) => r.date <= keep[1]) : -1;
  if (a >= 0 && b >= a) choose(a, b);
  else choose(0, rows.length - 1);
  openTab();
  reveal();
}
const title = () => {
  $('chartTitle').textContent = `${state.stat.label}, ${many() ? 'season by season' : 'match by match'}`;
  $('chartNote').textContent =
    `Each bar is a ${many() ? 'season' : 'match'}. The black line is the running average. Drag across the chart to look at one stretch.`;
};
function setPresets() {
  $('presets').innerHTML = presets()
    .map(([label, a, b]) => `<button type="button" data-from="${a}" data-to="${b}">${esc(label)}</button>`)
    .join('');
}
function setStat(key) {
  state.stat = statOf(key);
  $('stat').value = key;
  title();
  setPresets();
  drawChart();
  band();
  details();
}
const jump = (e) => {
  const b = e.target.closest('[data-from]');
  if (b) {
    const { from, to } = b.dataset;
    choose(Number(from), Number(to));
    [...document.querySelectorAll(`#${e.currentTarget.id} [data-from="${from}"][data-to="${to}"]`)][0]?.focus({
      preventScroll: true,
    });
  }
};
$('club').onchange = () => {
  state.team = $('club').value;
  load();
};
$('season').onchange = () => {
  const was = many();
  state.period = $('season').value;
  if (many() !== was) state.n = many() ? 38 : 10;
  $('season').dataset.touched = '1';
  load();
};
$('stat').onchange = () => setStat($('stat').value);
$('rival').onchange = () => {
  state.rival = $('rival').value;
  load([rows[state.from].date, rows[state.to].date]);
};
$('presets').onclick = $('runs').onclick = jump;
$('change').onclick = (e) => {
  const k = e.target.closest('[data-stat]')?.dataset.stat;
  if (k) {
    setStat(k);
    $('change').querySelector(`[data-stat=${k}]`)?.focus({ preventScroll: true });
  }
};
$('from').onchange = () => {
  const i = Number($('from').value);
  choose(i, Math.max(i, state.to));
};
$('to').onchange = () => {
  const i = Number($('to').value);
  choose(Math.min(i, state.from), i);
};
for (const r of document.querySelectorAll('[name=run]'))
  r.onchange = () => {
    state.n = Number(r.value);
    setPresets();
    drawChart();
    details();
  };
const FIRST = { 'On the ball': 'touches', Passing: 'assists', Shooting: 'goals', Defending: 'tackles' };
for (const r of document.querySelectorAll('[name=group]')) {
  r.checked = r.value === state.group;
  r.onchange = () => {
    state.group = r.value;
    state.sort = FIRST[r.value];
    people();
  };
}
for (const r of document.querySelectorAll('[name=per]')) {
  r.checked = (r.value === '90') === state.per90;
  r.onchange = () => {
    state.per90 = r.value === '90';
    people();
  };
}
$('squad').onclick = (e) => {
  const k = e.target.closest('[data-sort]')?.dataset.sort;
  if (k) {
    state.sort = k;
    people().then(() => $('squad').querySelector(`[data-sort=${k}]`)?.focus({ preventScroll: true }));
  }
};
onhashchange = openTab;
$('whole').onclick = () => choose(0, rows.length - 1);
$('ranks').onclick = (e) => {
  const k = e.target.closest('[data-stat]')?.dataset.stat;
  if (k) {
    setStat(k);
    location.hash = 'form';
  }
};
$('moreGames').onclick = () => {
  all = true;
  games(rows.slice(state.from, state.to + 1));
};
$('share').onclick = () => copyLink($('share'), {});
load(param('from') && param('to') ? [param('from'), param('to')] : null);
