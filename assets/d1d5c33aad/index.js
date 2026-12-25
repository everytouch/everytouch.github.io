// The home page: the goals of today's match, the visitor's club, and a result from this date.
// The day number picks today's match from the tracked games, so everyone gets the same one until midnight.
import { $, LEAGUES, REPLAY_COMPS, clubURL, getJSON, matchURL, myClub, replayURL, setMyClub, splitKey, years } from './site.js';
import { clubTag, day, ordinal, resultOf } from './views.js';
import { dayOf } from './days.js';
import { createShowcase } from './reel.js';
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

// ---------- Match of the day: the goals of one tracked game ----------
const list = await getJSON('data/reels.json').catch(() => null);
if (list) { const g = list[dayNumber(now) % list.length]; createShowcase(root).open(g.id, `${REPLAY_COMPS[g.comp]}, ${day(g.date, { day: 'numeric', month: 'long', year: 'numeric' })}`).then(() => { for (const a of document.querySelectorAll('.pitchline [data-full]')) a.href = replayURL(g.id); }).catch(() => {}); }
