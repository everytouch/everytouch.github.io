// The pages of one league season. Each has its own part: the matches, the title race, or the grid of every result.
import { $, getJSON, param, setParams, sorry, splitKey } from './site.js';
import { fixtures, grid as gridHTML, league as tableHTML } from './views.js';
import { tableAt } from './table.js';
import { createPlaces } from './places.js';
const key = document.documentElement.dataset.id,
  load = (holder) =>
    getJSON(`data/seasons/${key}.json`).catch(() => {
      sorry(holder);
      throw new Error('no data');
    });
if ($('fixtures')) matches();
else if ($('places')) race();
else if ($('grid')) results();
else if (param('week') || param('club'))
  location.replace(`matches/${location.search}`); // links from before matches had a page of their own
else if ($('after')) standings();

async function matches() {
  const { clubs, matches: list, weeks } = await load($('fixtures')),
    all = list.map((m) => ({ ...splitKey(key), ...m }));
  // Steps are matchweeks, or months in the few seasons where some matches have no known week.
  const steps = [...$('week').options].map((o) => o.value),
    inStep = (m, v) => (weeks ? m.week === Number(v) : (m.date?.slice(0, 7) ?? 'none') === v),
    last = steps.length - 1,
    first = steps.indexOf($('week').value);
  function draw() {
    const c = $('club').value,
      i = steps.indexOf($('week').value);
    $('pager').hidden = !!c;
    $('fixturesTitle').textContent = c ? `${c} matches` : 'Matches';
    $('prev').disabled = !i;
    $('next').disabled = i === last;
    $('fixtures').innerHTML = fixtures(
      all.filter((m) => (c ? m.homeShort === c || m.awayShort === c : inStep(m, steps[i]))),
    );
    setParams({ club: c, week: c || i === first ? '' : steps[i] });
  }
  const step = (by) => {
    $('week').value = steps[steps.indexOf($('week').value) + by];
    draw();
  };
  $('week').onchange = $('club').onchange = draw;
  $('prev').onclick = () => step(-1);
  $('next').onclick = () => step(1);
  const week = param('week'),
    club = param('club');
  if (steps.includes(week)) $('week').value = week;
  if (clubs.some((c) => c.team === club)) $('club').value = club;
  if (week || club) draw();
}
/** The table after any matchweek. The page arrives with the final one; the season's file loads when the slider first moves. */
function standings() {
  const slider = $('after'),
    last = Number(slider.max),
    { season } = splitKey(key),
    final = $('league').innerHTML,
    title = $('tableTitle').textContent,
    note = $('tableNote').textContent;
  let file,
    turn = 0;
  async function draw() {
    const w = Number(slider.value),
      mine = ++turn;
    $('afterText').textContent = w === last ? 'Final' : `Week ${w}`;
    slider.setAttribute('aria-valuetext', w === last ? 'Final table' : `After matchweek ${w}`);
    setParams({ after: w === last ? '' : w });
    if (w !== last) {
      file ??= load($('league'));
      const d = await file;
      if (mine !== turn) return;
      $('league').innerHTML = tableHTML(tableAt(d, w), season);
    } else $('league').innerHTML = final;
    $('tableTitle').textContent = w === last ? title : `Table after matchweek ${w}`;
    $('zones').hidden = w !== last;
    $('tableNote').textContent =
      w === last
        ? note
        : 'Postponed games count in the week they were first scheduled for. Level clubs are split by goal difference, then goals.';
  }
  slider.oninput = draw;
  const asked = Number(param('after'));
  if (Number.isInteger(asked) && asked > 0 && asked < last) {
    slider.value = asked;
    draw();
  }
}
async function race() {
  const { clubs } = await load($('places')),
    select = $('placesClub'),
    asked = param('club');
  if (clubs.some((c) => c.team === asked)) select.value = asked;
  const chart = createPlaces($('places'), clubs, select.value, (name) => {
    select.value = name;
    select.onchange();
  });
  select.onchange = () => {
    chart.pick(select.value);
    setParams({ club: select.value === clubs[0].team ? '' : select.value });
  };
}
async function results() {
  if (!$('grid').tBodies.length) {
    const d = await load($('grid')),
      { season } = splitKey(key);
    $('grid').innerHTML = gridHTML(
      d.clubs.map((c) => c.team),
      d.matches.map((m) => ({ ...splitKey(key), ...m })),
      season,
      !!d.matches[0].date,
    );
  }
  $('club').onchange = () => {
    const c = $('club').value;
    for (const td of $('grid').querySelectorAll('td[data-home]'))
      td.classList.toggle('faded', !!c && td.dataset.home !== c && td.dataset.away !== c);
  };
}
