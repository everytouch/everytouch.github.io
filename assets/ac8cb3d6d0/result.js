// One page for every league match without touch data. The address says which match: /match/?m=england-2010-11-arsenal-v-chelsea
import {
  $,
  ALL_LEAGUES,
  LEAGUES,
  REPLAYS,
  clubURL,
  inWords,
  leagueName,
  teamURL,
  fullName,
  getJSON,
  loadLeague,
  matchURL,
  param,
  replayURL,
  seasonURL,
  sharedLeagues,
  slug,
  sorry,
  years,
} from './site.js';
import { STORED, TEAM_STATS } from './form.js';
import { howItWent, timeline } from './timeline.js';
import {
  LONG,
  badge,
  clubTag,
  day,
  esc,
  fixture,
  kit,
  leagueSteps,
  ordinal,
  resultOf,
  trail,
  winnerOf,
} from './views.js';
const [, league, season, home, away] = (param('m') ?? '').match(/^(.+?)-(\d{4}(?:-\d\d)?)-(.+?)-v-(.+)$/) ?? [],
  none = () => {
    $('found').removeAttribute('aria-busy');
    $('found').hidden = true;
    $('none').hidden = false;
    document.title = `Match not found: ${document.title.split(': ').at(-1)}`;
  };
if (!ALL_LEAGUES[league]) none();
else {
  const oops = () => {
      sorry($('facts'));
      throw new Error('no data');
    },
    file = await getJSON(`data/seasons/${league}-${season}.json`).catch((e) => (/404/.test(e.message) ? null : oops()));
  const list = file?.matches.map((m) => ({ league, season, ...m })),
    m = list?.find((x) => slug(x.homeShort) === home && `${slug(x.awayShort)}${x.again ? `-${x.again}` : ''}` === away);
  if (!m) none();
  else if (m.id && REPLAYS) location.replace(matchURL(m));
  else {
    draw(
      m,
      list,
      (await Promise.all((await sharedLeagues(m.homeShort, m.awayShort)).map(loadLeague)).catch(oops)).flat(),
      file,
    );
    if (m.id) stats(m);
  }
}
/** Both sides' totals. Only matches with full stats have them. */
async function stats(m) {
  const sides = (await getJSON(`data/stats/${m.league}-${m.season}.json`).catch(() => null))?.[m.id];
  if (!sides) return;
  $('statsRows').innerHTML = STORED.map((k, i) => ({
    s: TEAM_STATS.find((x) => x.key === k),
    a: sides[0][i],
    b: sides[1][i],
  }))
    .filter((x) => x.s)
    .map(({ s, a, b }) => {
      const text = (v) => (s.key === 'xg' ? v.toFixed(2) : `${Math.round(v)}${s.unit ?? ''}`),
        more = s.low || s.neutral ? '' : a > b ? ' class="ahead"' : '',
        less = s.low || s.neutral ? '' : b > a ? ' class="ahead"' : '';
      return `<div><dt>${s.label}</dt><dd${more}>${text(a)}</dd><i style="--a:${(a + b ? (a / (a + b)) * 100 : 50).toFixed(1)}%" aria-hidden="true"></i><dd${less}>${text(b)}</dd></div>`;
    })
    .join('');
  $('statsHome').textContent = m.homeShort;
  $('statsAway').textContent = m.awayShort;
  $('stats').hidden = false;
  $('noStats').hidden = true;
  const film = (await getJSON('data/filmed.json').catch(() => ({})))[m.id];
  if (film)
    $('stats').insertAdjacentHTML(
      'beforeend',
      `<p class="more"><a class="button" href="https://www.youtube.com/watch?v=${film}">Watch the full match on YouTube</a> <a class="button" href="/film-room/${m.id}/">What worked in this match</a></p>`,
    );
}
function draw(m, list, all, file) {
  const title = `${m.homeShort} ${m.homeScore}–${m.awayScore} ${m.awayShort}`,
    won = winnerOf(m),
    dated = file.matches.every((x) => x.date),
    five = !!LEAGUES[league];
  document.title = `${title}, ${years(season)}: ${document.title.split(': ').at(-1)}`;
  const scorers = (side) =>
    (m.goals?.[side] ?? [])
      .map(
        (g) =>
          `${g.name} ${g.goals.map((x) => `${x.at}'${x.kind === 'pen' ? ' (penalty)' : x.kind === 'og' ? ' (own goal)' : ''}`).join(', ')}`,
      )
      .join(', ');
  for (const [side, name, i] of [
    ['home', m.homeShort, 0],
    ['away', m.awayShort, 1],
  ]) {
    const k = kit(name),
      box = $(side);
    box.className = `team ${side} ${k.cls}`;
    box.style.cssText = k.style;
    box.querySelector('h2').innerHTML =
      `<a href="${dated || five ? teamURL(name, season) : clubURL(name)}">${name}</a>`;
    box.querySelector('p').textContent = scorers(i);
  }
  $('trail').firstElementChild.innerHTML = trail([
    ...leagueSteps(league, season),
    ...(m.date || five
      ? [
          [
            'Matches',
            `${seasonURL(league, season)}matches/${file.weeks ? (m.week ? `?week=${m.week}` : '') : m.date ? `?week=${m.date.slice(0, 7)}` : ''}`,
          ],
        ]
      : [['Results grid', `${seasonURL(league, season)}results/`]]),
    [title],
  ]);
  if (!five)
    $('noStats').textContent = `There are no match stats: the free sources give results only for ${inWords(league)}.`;
  $('title').textContent = title;
  $('score').textContent = `${m.homeScore} – ${m.awayScore}`;
  $('clock').textContent = m.half ? `Half time ${m.half[0]}–${m.half[1]}` : 'Full time';
  $('where').innerHTML =
    `${m.week ? `Matchweek ${m.week}` : 'League match'}, ${m.date ? day(m.date, LONG) : 'date not known'}${m.stadium ? `, ${esc(m.stadium)}` : ''}`;
  // The table on the morning of the match, from every earlier match of the season.
  const before = m.date && list.filter((x) => x.date && x.date < m.date),
    rows = new Map(file.clubs.map((c) => [c.team, { team: c.team, points: 0, gd: 0, f: 0, n: 0 }]));
  for (const x of before || [])
    for (const t of [x.homeShort, x.awayShort]) {
      const r = resultOf(x, t),
        q = rows.get(t);
      q.n++;
      q.points += { W: 3, D: 1, L: 0 }[r.letter];
      q.gd += r.f - r.a;
      q.f += r.f;
    }
  const table = [...rows.values()].sort((a, b) => b.points - a.points || b.gd - a.gd || b.f - a.f),
    facts = [];
  facts.push(won ? `${won} won${m.awarded ? ', by decision of the league' : ''}.` : 'The match was drawn.');
  if (!m.awarded) facts.push(...howItWent(m).map(esc));
  const went = timeline(m);
  $('wentPanel').hidden = !went;
  $('went').innerHTML = went;
  if (m.note) facts.push(`${esc(m.note)}${/[.!?]$/.test(m.note) ? '' : '.'}`);
  if (m.unsure) facts.push('Sources give dates one day apart for this match.');
  if (m.date && list.every((x) => x.date))
    for (const t of [m.homeShort, m.awayShort]) {
      const q = rows.get(t),
        last = file.clubs.findIndex((c) => c.team === t) + 1;
      facts.push(
        q.n
          ? `${t} went into it ${ordinal(table.indexOf(q) + 1)}, with ${q.points} point${q.points === 1 ? '' : 's'} from ${q.n} match${q.n === 1 ? '' : 'es'}, and finished the season ${ordinal(last)}.`
          : `It was the first match of the season for ${t}, who finished ${ordinal(last)}.`,
      );
    }
  $('facts').innerHTML =
    `${facts.map((f) => `<p>${f}</p>`).join('')}${m.open ? `<p class="actions"><a class="button main" href="${replayURL(m.open)}">Watch the replay</a>${m.goals || m.homeScore + m.awayScore ? `<a class="button" href="${replayURL(m.open)}&amp;goals=1">Play the goals</a>` : ''}</p>` : ''}`;
  if (m.open) $('noStats').hidden = true;
  const form = (t) =>
    (before || [])
      .filter((x) => x.homeShort === t || x.awayShort === t)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-5)
      .reverse();
  $('form').innerHTML = [m.homeShort, m.awayShort]
    .map((t) => {
      const games = form(t);
      return `<div><h3>${clubTag(t)}</h3>${
        games.length
          ? `<table class="data games"><tbody>${games
              .map((x) => {
                const r = resultOf(x, t);
                return `<tr><td>${day(x.date, { day: 'numeric', month: 'short' })}</td><th scope="row"><a href="${matchURL(x)}">${clubTag(r.other)} ${r.home ? 'at home' : 'away'}</a></th><td>${badge(r.letter)} ${r.f}–${r.a}</td></tr>`;
              })
              .join('')}</tbody></table>`
          : `<p class="note">${m.date ? 'No earlier matches this season.' : 'Needs the date of this match.'}</p>`
      }</div>`;
    })
    .join('');
  const pair = all
      .filter(
        (x) => [x.homeShort, x.awayShort].includes(m.homeShort) && [x.homeShort, x.awayShort].includes(m.awayShort),
      )
      .sort((x, y) => x.season.localeCompare(y.season) || (x.date ?? '').localeCompare(y.date ?? '')),
    several = new Set(pair.map((x) => x.league)).size > 1,
    tally = (t) => pair.filter((x) => winnerOf(x) === t).length,
    a = tally(m.homeShort),
    b = tally(m.awayShort);
  $('pairNote').textContent =
    `${pair.length} league match${pair.length === 1 ? '' : 'es'} since 2010: ${m.homeShort} won ${a}, ${m.awayShort} won ${b}, ${pair.length - a - b} drawn.`;
  $('pair').innerHTML = [...pair]
    .reverse()
    .map(
      (x) =>
        `<div class="met${x.season === season && x.homeShort === m.homeShort && x.again === m.again ? ' on' : ''}"${several ? ` title="${leagueName(x.league)}"` : ''}><span>${years(x.season)}</span>${fixture(x)}</div>`,
    )
    .join('');
  $('found').removeAttribute('aria-busy');
}
