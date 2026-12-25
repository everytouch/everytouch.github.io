// The picker for games with full stats: a league, then a season.
import { $, LEAGUES, getJSON, param, setParams, sorry, splitKey } from './site.js';
import { fixtures } from './views.js';
const league = $('trackLeague'),
  season = $('trackSeason');
let turn = 0;
const moved = { runs: '/film-room/runs/#runs', film: '/film-room/games/' }[param('kind')];
if (moved) location.replace(moved); // these lists used to be on this page
/** Only the seasons of the chosen league that have games to show. */
function seasons(want) {
  const mine = [...season.options].filter((o) => {
    const on = o.dataset.league === league.value;
    o.hidden = o.disabled = !on;
    return on;
  });
  season.value = (mine.find((o) => o.value === want) ?? mine[0]).value;
}
async function draw() {
  const key = season.value,
    now = ++turn,
    d = await getJSON(`data/seasons/${key}.json`).catch(() => null);
  if (now !== turn) return;
  if (!d) {
    sorry($('trackList'));
    return;
  }
  const all = d.matches
    .filter((m) => m.id)
    .map((m) => ({ ...splitKey(key), ...m }))
    .sort((a, b) => a.date.localeCompare(b.date));
  $('trackList').innerHTML = fixtures(all);
  $('trackCount').textContent = `${all.length} matches, ${LEAGUES[league.value].name}.`;
}
league.onchange = () => {
  seasons();
  draw();
  setParams({ season: season.value });
};
season.onchange = () => {
  draw();
  setParams({ season: season.value });
};
const asked = param('season') ?? '',
  want = [...season.options].find((o) => o.value === asked),
  by = param('league');
if (want) league.value = want.dataset.league;
else if ([...league.options].some((o) => o.value === by)) league.value = by;
seasons(want?.value);
draw();
