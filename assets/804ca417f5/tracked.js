// The picker for games that have more than a score. On the home page it shows a few; its own page shows all.
import { $, LEAGUES, getJSON, param, setParams, sorry, splitKey } from './site.js';
import { fixtures } from './views.js';
const root = $('tracked'), small = Number(root.dataset.small) || 0, league = $('trackLeague'), season = $('trackSeason'); let turn = 0, touched = false;
const kind = () => root.querySelector('input[name=kind]:checked').value;
function link() { const q = new URLSearchParams(kind() === 'stats' ? { season: season.value } : { kind: kind() }); if (small) $('trackAll').href = `/tracked/?${q}`; else if (touched) setParams({ kind: kind() === 'stats' ? '' : kind(), season: kind() === 'stats' ? season.value : '' }); }
function open() { for (const d of root.querySelectorAll('[data-kind]')) d.hidden = d.dataset.kind !== kind(); for (const l of root.querySelectorAll('[data-only]')) l.hidden = l.dataset.only !== kind(); if (!small) $('trackCount').hidden = kind() !== 'stats'; link(); }
/** Only the seasons of the chosen league that have games to show. */
function seasons(want) { const mine = [...season.options].filter((o) => { const on = o.dataset.league === league.value; o.hidden = o.disabled = !on; return on; }); season.value = (mine.find((o) => o.value === want) ?? mine[0]).value; }
async function draw() {
  const key = season.value, now = ++turn, d = await getJSON(`data/seasons/${key}.json`).catch(() => null); if (now !== turn) return; if (!d) { sorry($('trackList')); return; }
  const all = d.matches.filter((m) => m.id).map((m) => ({ ...splitKey(key), ...m })).sort((a, b) => a.date.localeCompare(b.date)); $('trackList').innerHTML = fixtures(small ? all.slice(0, small) : all); if (!small) $('trackCount').textContent = `${all.length} matches, ${LEAGUES[league.value].name}.`; link();
}
for (const i of root.querySelectorAll('input[name=kind]')) i.onchange = () => { touched = true; open(); };
league.onchange = () => { touched = true; seasons(); draw(); }; season.onchange = () => { touched = true; draw(); };
if (!small) {
  const asked = param('season') ?? '', want = [...season.options].find((o) => o.value === asked), by = LEAGUES[param('league')] ? param('league') : null, box = root.querySelector(`input[name=kind][value="${['runs', 'film'].includes(param('kind')) ? param('kind') : 'stats'}"]`); box.checked = true;
  if (want) league.value = want.dataset.league; else if (by && [...league.options].some((o) => o.value === by)) league.value = by; seasons(want?.value); draw();
}
open();
