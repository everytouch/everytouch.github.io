// A player's page: one season at a time, or all of them together.
import { $, REPLAYS, clubURL, getJSON, param, setParams, show, sorry, splitKey } from './site.js';
import { allSeasons, kit, playerFacts, playerLog, playerStats } from './views.js';
import { createPitch, drawPlayer, el } from './pitch.js';
const [stats, p] = await Promise.all([
  getJSON('data/stats.json'),
  getJSON(`data/players/${document.documentElement.dataset.id}.json`),
]).catch(() => {
  sorry($('stage'));
  throw new Error('no data');
});
const pitch = createPitch($('stage'), `Heatmap for ${p.name}, attacking left to right`),
  known = (k) => stats.some((s) => s.key === k),
  first = $('season').value,
  keys = [...$('season').options].map((o) => o.value);
let season = keys.includes(param('season')) ? param('season') : first,
  stat = known(param('stat')) ? param('stat') : 'touches',
  s;
el('text', { x: 0, y: -1.3, class: 'dir' }, pitch.svg).textContent = 'Attacking left to right →';
const matches = p.matches.map((m) => ({ ...m, ...splitKey(p.seasons[m.s].key) }));
function pick(drawn) {
  const j = p.seasons.findIndex((x) => x.key === season),
    i = stats.findIndex((x) => x.key === stat),
    x = stats[i];
  $('season').value = season;
  $('stat').value = stat;
  if (!drawn || season !== first) {
    s = j < 0 ? allSeasons(p) : p.seasons[j];
    const k = kit(s.teams[0]),
      row = $('season').selectedOptions[0];
    $('band').className = `slab ${k.cls}`;
    $('band').style.cssText = k.style;
    $('facts').innerHTML = playerFacts(stats, s);
    $('about').innerHTML = row.dataset.about;
    $('totalsNote').textContent = row.dataset.note;
  } else s = p.seasons[j];
  const map = drawPlayer(pitch, p, j, i, stat === 'xg');
  if (!REPLAYS)
    $('mapNote').textContent = map
      ? 'Every touch in the matches counted here. Brighter means more.'
      : 'Too few touches for a heatmap.';
  if (drawn && season === first && stat === 'touches') return; // the page already shows this one
  $('totals').tBodies[0].innerHTML = playerStats(stats, s, stat);
  $(REPLAYS ? 'mapTitle' : 'statTitle').textContent = `${show(s.totals[i], x)} ${x.label.toLowerCase()}`;
  $('help').textContent = `${x.help}${REPLAYS ? ' Brighter means more.' : ''}`;
  $('log').innerHTML = playerLog({ ...p, matches: j < 0 ? matches : matches.filter((m) => m.s === j) }, x, i);
  setParams({ season: season === first ? '' : season, stat: stat === 'touches' ? '' : stat });
}
$('totals').onclick = (e) => {
  const key = e.target.closest('tr[data-stat]')?.dataset.stat;
  if (key && e.target.closest('button')) {
    stat = key;
    pick();
    if (!REPLAYS) {
      location.hash = 'matches';
      return;
    }
    $('totals').querySelector(`[data-stat=${key}] button`).focus({ preventScroll: true });
  }
};
$('stat').onchange = () => {
  stat = $('stat').value;
  pick();
};
$('season').onchange = () => {
  season = $('season').value;
  pick();
};
pick(true);
