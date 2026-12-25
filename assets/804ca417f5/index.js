// The home page: today's match, the visitor's club, and a result from this date.
// The day number picks today's match from a fixed list, so everyone gets the same one until midnight.
import { $, LEAGUES, clubURL, getJSON, matchURL, myClub, setMyClub, splitKey, years } from './site.js';
import { clubTag, day, ordinal, resultOf } from './views.js';
import { dayOf } from './days.js';
import './tracked.js';
const now = new Date(), root = $('live');
const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

// ---------- Your club: its latest season, its last match, and all its seasons ----------
const picker = $('myclub'); let turn = 0;
async function showClub() {
  const name = myClub(), option = name && [...picker.options].find((o) => o.value === name), mine = ++turn; picker.value = option ? name : ''; if (!option) { $('mine').hidden = true; return; }
  const key = option.dataset.last, { league, season } = splitKey(key), d = await getJSON(`data/seasons/${key}.json`).catch(() => null); if (!d || mine !== turn) return;
  const place = d.clubs.findIndex((c) => c.team === name), c = d.clubs[place], m = d.matches.filter((x) => x.date && (x.homeShort === name || x.awayShort === name)).sort((a, b) => a.date.localeCompare(b.date)).at(-1), r = resultOf(m, name), n = Number(option.dataset.count);
  const tile = (href, title, line, small) => `<a href="${href}"><b>${title}</b><span>${line}</span><small>${small}</small></a>`;
  $('mine').innerHTML = tile(`/team/?club=${encodeURIComponent(name)}&amp;season=${season}`, clubTag(name, 24), `${place ? ordinal(place + 1) : 'Champions'}, ${c.points} points`, `${LEAGUES[league].name} ${years(season)}`)
    + tile(matchURL({ league, season, ...m }), 'Last match', `${{ W: 'Beat', D: 'Drew with', L: 'Lost to' }[r.letter]} ${r.other} ${r.f}–${r.a}`, `${r.home ? 'Home' : 'Away'}, ${day(m.date)}`)
    + tile(clubURL(name), 'Every season', `${n} since 2010`, 'Tables, matches and trophies'); $('mine').hidden = false;
}
picker.onchange = () => { setMyClub(picker.value); showClub(); }; showClub();

// ---------- On this day ----------
dayOf(now).then(({ list: [m] }) => { $('todayLine').textContent = `${m.home} ${m.score.join('–')} ${m.away}, ${m.date.slice(0, 4)}`; }).catch(() => {});

// ---------- Match of the day ----------
const list = await getJSON('data/daily.json').catch(() => null);
if (list) {
  const m = list[dayNumber(now) % list.length], url = matchURL({ ...m, homeShort: m.home, awayShort: m.away }), [home, away] = m.score;
  $('todayMeta').textContent = `${LEAGUES[m.league].name} ${years(m.season)}, ${day(m.date, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  $('liveHome').innerHTML = clubTag(m.home, 22); $('liveAway').innerHTML = clubTag(m.away, 22); $('liveScore').textContent = `${home} – ${away}`; for (const a of document.querySelectorAll('[data-today]')) a.href = url;
  $('todayStats').innerHTML = [['Shots', 0], ['On target', 0], ['Expected goals', 2], ['Possession', 0, '%']].map(([label, digits, unit = ''], i) => { const [a, b] = m.stats[i], share = a + b ? (a / (a + b)) * 100 : 50; return `<div><dt>${label}</dt><dd>${a.toFixed(digits)}${unit}</dd><i style="--a:${share.toFixed(1)}%" aria-hidden="true"></i><dd>${b.toFixed(digits)}${unit}</dd></div>`; }).join('');
  root.classList.add('ready');
  if ($('liveMap')) { root.dataset.match = m.id; root.dataset.player = m.star[0]; (await import('./live.js')).startLive(root); }
}
