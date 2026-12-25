import { $, CLUBS, getJSON, param, plain, setParams, sorry } from './site.js';
import { whose } from './clubs.js';
import { esc, playerTable } from './views.js';
const HOME = 'england-2015-16',
  START = 50,
  FIRST = { 'On the ball': 'touches', Passing: 'assists', Shooting: 'goals', Defending: 'tackles' };
const fail = () => {
    sorry($('count'));
    throw new Error('no data');
  },
  stats = await getJSON('data/stats.json').catch(fail);
if ([...$('season').options].some((o) => o.value === param('season'))) $('season').value = param('season');
const asked = stats.find((s) => s.key === param('stat')) ?? stats.find((s) => s.key === 'goals'),
  state = { group: asked.group, sort: asked.key, per90: param('per') === '90', all: false };
let players = [],
  covers = {};
async function load(first) {
  const key = $('season').value,
    d = await getJSON(`data/season-players/${key}.json`).catch(fail);
  if (key !== $('season').value) return;
  ({ players, covers } = d);
  state.all = false;
  const wanted = first ? param('club') : $('club').value,
    names = [...new Set(players.flatMap((p) => p.teams))].filter((t) => !covers.club || t === covers.club).sort();
  $('club').innerHTML = `<option value="">All clubs</option>${names.map((n) => `<option>${esc(n)}</option>`).join('')}`;
  $('club').value = names.includes(wanted) ? wanted : '';
  $('club').parentNode.hidden = names.length < 2;
  $('covers').textContent =
    covers.full && covers.matches === covers.of
      ? ''
      : `Based on ${covers.matches} of ${covers.club ? `${whose(covers.club)} ` : 'the season’s '}${covers.of} matches. The rest have no free player data.`;
  $('covers').hidden = !$('covers').textContent;
  if (!first || location.search) draw();
}
function draw() {
  const team = $('club').value,
    line = $('line').value,
    min = Number($('min').value),
    find = plain($('find').value.trim()),
    stat = stats.find((s) => s.key === state.sort);
  const list = players.filter(
    (p) =>
      (!team || p.teams.includes(team)) &&
      (!line || p.line === line) &&
      p.minutes >= min &&
      plain(p.name).includes(find),
  );
  setParams({
    season: covers.key === HOME ? '' : covers.key,
    stat: state.sort,
    club: team,
    line,
    min: min || '',
    per: state.per90 ? '90' : '',
  });
  $('count').textContent = list.length
    ? `${list.length} outfield player${list.length === 1 ? '' : 's'}, ranked by ${stat.label.toLowerCase()}${state.per90 ? ' per 90 minutes' : ''}. ${stat.help}`
    : 'No players match these filters. Try fewer minutes or another club.';
  $('table').innerHTML = playerTable(stats, list, {
    ...state,
    limit: state.all ? Infinity : START,
    season: covers.key,
  });
  $('more').parentNode.hidden = state.all || list.length <= START;
  $('more').textContent = `Show all ${list.length}`;
}
for (const r of document.querySelectorAll('[name=group]')) {
  r.checked = r.value === state.group;
  r.onchange = () => {
    state.group = r.value;
    state.sort = FIRST[r.value];
    draw();
  };
}
for (const r of document.querySelectorAll('[name=per]')) {
  r.checked = (r.value === '90') === state.per90;
  r.onchange = () => {
    state.per90 = r.value === '90';
    if (state.per90 && $('min').value === '0') $('min').value = '900';
    draw();
  };
}
$('table').onclick = (e) => {
  const key = e.target.closest('[data-sort]')?.dataset.sort;
  if (key) {
    state.sort = key;
    draw();
    $('table').querySelector(`[data-sort=${key}]`).focus();
  }
};
$('more').onclick = () => {
  state.all = true;
  draw();
};
for (const id of ['line', 'min']) if ([...$(id).options].some((o) => o.value === param(id))) $(id).value = param(id);
for (const id of ['club', 'line', 'min']) $(id).onchange = draw;
$('find').oninput = draw;
$('season').onchange = () => load(false);
await load(true);
