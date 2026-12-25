// The home page: the goals of today's match, the visitor's club, and a result from this date.
// The day number picks today's match from the tracked games, so everyone gets the same one until midnight.
import {
  $,
  LEAGUE_ORDER,
  NOW_LEAGUES,
  REPLAY_COMPS,
  clubURL,
  getJSON,
  h,
  leagueName,
  matchURL,
  myClub,
  replayURL,
  seasonOf,
  seasonURL,
  setMyClub,
  whereabouts,
  years,
} from './site.js';
import { clubTag, day, ordinal, resultOf } from './views.js';
import { dayOf } from './days.js';
import { percent } from './odds.js';
import { createShowcase } from './reel.js';
const now = new Date(),
  root = $('live');
const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);

// ---------- Your club: its latest season, its last match, and all its seasons ----------
const picker = $('myclub');
let turn = 0;
async function showClub() {
  const name = myClub(),
    mine = ++turn,
    W = await whereabouts().catch(() => null);
  if (!W || mine !== turn) return;
  if (picker.options.length === 1) {
    const by = Map.groupBy([...W.clubs], ([, s]) => s[0].league);
    picker.append(
      ...LEAGUE_ORDER.filter((l) => by.has(l)).map((l) =>
        h('optgroup', { label: leagueName(l) }, ...by.get(l).map(([c]) => new Option(c, c))),
      ),
    );
  }
  const spells = W.clubs.get(name);
  picker.value = spells ? name : '';
  if (!spells) {
    $('mine').hidden = true;
    return;
  }
  // Its latest season with dated matches. A few leagues have seasons with a table only.
  const seasons = spells.flatMap(({ league, from, to }) =>
      Array.from({ length: to - from + 1 }, (_, i) => ({ league, season: seasonOf(league, to - i) })),
    ),
    { league, season } = seasons.find((x) => !W.undated[x.league]?.includes(x.season)) ?? {},
    n = seasons.length,
    now = await getJSON('data/now.json').catch(() => ({})),
    playing = NOW_LEAGUES.find((l) => now[l]?.clubs.some((c) => c.team === name)),
    here = playing ? now[playing].clubs.findIndex((c) => c.team === name) : -1;
  if (mine !== turn) return;
  const tile = (href, title, line, small) =>
      `<a href="${href}"><b>${title}</b><span>${line}</span><small>${small}</small></a>`,
    every = tile(
      clubURL(name),
      league ? 'Every season' : clubTag(name, 24),
      `${n} since 2010`,
      'Tables, matches and trophies',
    );
  if (!league) {
    $('mine').innerHTML = every;
    $('mine').hidden = false;
    return;
  }
  const d = await getJSON(`data/seasons/${league}-${season}.json`).catch(() => null);
  if (!d || mine !== turn) return;
  const place = d.clubs.findIndex((c) => c.team === name),
    c = d.clubs[place],
    m = d.matches
      .filter((x) => x.date && (x.homeShort === name || x.awayShort === name))
      .sort((a, b) => a.date.localeCompare(b.date))
      .at(-1),
    r = resultOf(m, name);
  const up = playing && now[playing].rules.up,
    { points, chance, down } = playing ? now[playing].clubs[here] : {};
  $('mine').innerHTML =
    (playing
      ? tile(
          `${seasonURL(playing, now[playing].season)}what-if/?club=${encodeURIComponent(name)}`,
          'This season',
          `${ordinal(here + 1)}, ${points} points`,
          down > chance
            ? `Down in ${percent(down)} of endings`
            : `${up ? 'Up' : 'Champions'} in ${percent(chance)} of endings`,
        )
      : '') +
    tile(
      `/team/?club=${encodeURIComponent(name)}&amp;season=${season}`,
      playing ? years(season) : clubTag(name, 24),
      `${ordinal(place + 1)}, ${c.points} points`,
      `${leagueName(league)}`,
    ) +
    tile(
      matchURL({ league, season, ...m }),
      'Last match',
      `${{ W: 'Beat', D: 'Drew with', L: 'Lost to' }[r.letter]} ${r.other} ${r.f}–${r.a}`,
      `${r.home ? 'Home' : 'Away'}, ${day(m.date)}`,
    ) +
    every;
  $('mine').hidden = false;
}
picker.onchange = () => {
  setMyClub(picker.value);
  showClub();
};
showClub();

// ---------- On this day ----------
dayOf(now)
  .then(({ list: [m] }) => {
    $('todayLine').textContent = `${m.home} ${m.score.join('–')} ${m.away}, ${m.date.slice(0, 4)}`;
  })
  .catch(() => {});

// ---------- Match of the day: the goals of one tracked game ----------
const list = await getJSON('data/reels.json').catch(() => null);
if (list) {
  const g = list[dayNumber(now) % list.length];
  createShowcase(root)
    .open(g.id, `${REPLAY_COMPS[g.comp]}, ${day(g.date, { day: 'numeric', month: 'long', year: 'numeric' })}`)
    .then(() => {
      for (const a of document.querySelectorAll('.pitchline [data-full]')) a.href = replayURL(g.id);
    })
    .catch(() => {});
}
