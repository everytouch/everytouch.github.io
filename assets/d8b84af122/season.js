// One league season: matches by week or club, the table, places week by week, and every result.
import { $, getJSON, param, setParams, sorry, splitKey } from './site.js';
import { fixtures } from './views.js';
import { createPlaces } from './places.js';
const key = document.documentElement.dataset.id, { clubs, matches: list, weeks } = await getJSON(`data/seasons/${key}.json`).catch(() => { sorry($('fixtures')); throw new Error('no data'); }), matches = list.map((m) => ({ ...splitKey(key), ...m }));
// Steps are matchweeks, or months in the few seasons where some matches have no known week.
const steps = [...$('week').options].map((o) => o.value), inStep = (m, v) => (weeks ? m.week === Number(v) : (m.date?.slice(0, 7) ?? 'none') === v), last = steps.length - 1, first = steps.indexOf($('week').value);
function draw() {
  const c = $('club').value, i = steps.indexOf($('week').value);
  $('pager').hidden = !!c; $('fixturesTitle').textContent = c ? `${c} matches` : 'Matches'; $('prev').disabled = !i; $('next').disabled = i === last;
  $('fixtures').innerHTML = fixtures(matches.filter((m) => (c ? m.homeShort === c || m.awayShort === c : inStep(m, steps[i])))); $('fixtures').scrollTop = 0;
  for (const r of $('league').tBodies[0].rows) r.classList.toggle('on', r.dataset.club === c);
  for (const td of $('grid').querySelectorAll('td[data-home]')) td.classList.toggle('faded', !!c && td.dataset.home !== c && td.dataset.away !== c);
  setParams({ club: c, week: c || i === first ? '' : steps[i] });
}
const step = (by) => { $('week').value = steps[steps.indexOf($('week').value) + by]; draw(); };
$('week').onchange = $('club').onchange = draw; $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
const week = param('week'), club = param('club');
if (steps.includes(week)) $('week').value = week; if (clubs.some((c) => c.team === club)) $('club').value = club; if (week || club) draw();
if ($('places')) { const places = createPlaces($('places'), clubs, $('placesClub').value, (name) => { $('placesClub').value = name; places.pick(name); }); $('placesClub').onchange = () => places.pick($('placesClub').value); }
