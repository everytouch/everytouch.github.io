// The pages of one league season. Each has its own part: the matches, the title race, or the grid of every result.
import { $, getJSON, param, setParams, sorry, splitKey } from './site.js';
import { fixtures } from './views.js';
import { createPlaces } from './places.js';
const key = document.documentElement.dataset.id, load = (holder) => getJSON(`data/seasons/${key}.json`).catch(() => { sorry(holder); throw new Error('no data'); });
if ($('fixtures')) matches(); else if ($('places')) race(); else if ($('grid')) results();
else if (param('week') || param('club')) location.replace(`matches/${location.search}`); // links from before matches had a page of their own

async function matches() {
  const { clubs, matches: list, weeks } = await load($('fixtures')), all = list.map((m) => ({ ...splitKey(key), ...m }));
  // Steps are matchweeks, or months in the few seasons where some matches have no known week.
  const steps = [...$('week').options].map((o) => o.value), inStep = (m, v) => (weeks ? m.week === Number(v) : (m.date?.slice(0, 7) ?? 'none') === v), last = steps.length - 1, first = steps.indexOf($('week').value);
  function draw() {
    const c = $('club').value, i = steps.indexOf($('week').value);
    $('pager').hidden = !!c; $('fixturesTitle').textContent = c ? `${c} matches` : 'Matches'; $('prev').disabled = !i; $('next').disabled = i === last;
    $('fixtures').innerHTML = fixtures(all.filter((m) => (c ? m.homeShort === c || m.awayShort === c : inStep(m, steps[i]))));
    setParams({ club: c, week: c || i === first ? '' : steps[i] });
  }
  const step = (by) => { $('week').value = steps[steps.indexOf($('week').value) + by]; draw(); };
  $('week').onchange = $('club').onchange = draw; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  const week = param('week'), club = param('club');
  if (steps.includes(week)) $('week').value = week; if (clubs.some((c) => c.team === club)) $('club').value = club; if (week || club) draw();
}
async function race() {
  const { clubs } = await load($('places')), select = $('placesClub'), asked = param('club'); if (clubs.some((c) => c.team === asked)) select.value = asked;
  const chart = createPlaces($('places'), clubs, select.value, (name) => { select.value = name; select.onchange(); });
  select.onchange = () => { chart.pick(select.value); setParams({ club: select.value === clubs[0].team ? '' : select.value }); };
}
function results() {
  $('club').onchange = () => { const c = $('club').value; for (const td of $('grid').querySelectorAll('td[data-home]')) td.classList.toggle('faded', !!c && td.dataset.home !== c && td.dataset.away !== c); };
}
