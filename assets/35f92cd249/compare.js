import { $, REPLAYS, copyLink, getJSON, h, keyName, param, playerURL, setParams, show, sorry } from './site.js';
import { kit } from './views.js';
import { createPitch, drawPlayer, el } from './pitch.js';
const HOME = 'england-2015-16',
  SIDES = ['a', 'b'],
  fail = () => {
    sorry($('aMap'));
    throw new Error('no data');
  },
  stats = await getJSON('data/stats.json').catch(fail),
  lists = {},
  load = async (key) => (lists[key] ??= (await getJSON(`data/season-players/${key}.json`)).players);
const keys = [...$('aSeason').options].map((o) => o.value),
  season = { a: keys.includes(param('as')) ? param('as') : HOME, b: keys.includes(param('bs')) ? param('bs') : HOME },
  [listA, listB] = await Promise.all([load(season.a), load(season.b)]).catch(fail),
  one = (list, id) => list.find((p) => p.id === Number(id)),
  named = (list, n) => list.find((p) => p.name === n);
const a = one(listA, param('a')) ?? named(listA, 'Jamie Vardy') ?? listA[0],
  b =
    one(listB, param('b')) ??
    (param('a')
      ? (listB.find((p) => p.line === a.line && p.teams[0] !== a.teams[0]) ??
        listB.find((p) => p.line === a.line && p.id !== a.id))
      : named(listB, 'Harry Kane')) ??
    listB[1];
/** Fills a side's player list, by club. */
async function fill(s) {
  const players = await load(season[s]);
  $(`${s}Season`).value = season[s];
  $(s).replaceChildren(
    ...[
      ...Map.groupBy(
        [...players].sort((x, y) => x.name.localeCompare(y.name)),
        (p) => p.teams[0],
      ),
    ]
      .sort(([x], [y]) => x.localeCompare(y))
      .map(([club, group]) => h('optgroup', { label: club }, ...group.map((p) => new Option(p.name, p.id)))),
  );
  return players;
}
await Promise.all(SIDES.map(fill));
const state = {
    a,
    b,
    stat: stats.some((s) => s.key === param('stat')) ? param('stat') : param('a') ? 'touches' : 'shots',
  },
  full = {},
  pitches = {};
for (const s of SIDES) {
  pitches[s] = createPitch($(`${s}Map`), 'Season heatmap, attacking left to right');
}
const rate = (p, i) => (p.totals[i] / p.minutes) * 90;
const rows = stats.map((s, i) => {
  const cells = [h('td', {}), h('td', {})],
    row = h(
      'tr',
      { title: s.help },
      cells[0],
      h(
        'th',
        { scope: 'row' },
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              state.stat = s.key;
              draw();
            },
          },
          s.label,
        ),
      ),
      cells[1],
    );
  $('duel').tBodies[0].append(row);
  return { s, i, row, cells };
});
let turn = 0;
async function draw() {
  const mine = ++turn,
    i = stats.findIndex((s) => s.key === state.stat),
    stat = stats[i];
  $('stat').value = state.stat;
  setParams({
    a: state.a.id,
    as: season.a === HOME ? '' : season.a,
    b: state.b.id,
    bs: season.b === HOME ? '' : season.b,
    stat: state.stat,
  });
  $('mapTitle').textContent = REPLAYS ? stat.label : 'Where they touched the ball';
  const short = SIDES.map((s) => state[s]).filter((p) => p.minutes < 450);
  $('help').textContent =
    `${REPLAYS ? stat.help : 'The maps show every touch. The stat you pick changes the numbers.'} Each map is scaled to its own player.${short.length ? ` ${short.map((p) => p.name).join(' and ')} played under 450 minutes, so per 90 numbers can mislead.` : ''}`;
  for (const s of SIDES) {
    const p = state[s],
      k = kit(p.teams[0]),
      card = $(`${s}Card`);
    $(s).value = p.id;
    card.className = `contender ${k.cls}`;
    card.style.cssText = k.style;
    $(`${s}Name`).replaceChildren(h('a', { href: `${playerURL(p)}?season=${season[s]}` }, p.name));
    $(`${s}About`).textContent =
      `${p.teams.join(' and ')}. ${p.position}. ${p.apps} appearances, ${p.minutes.toLocaleString('en-US')} minutes.`;
    $(`${s}Head`).textContent = p.name;
    $(`${s}Says`).textContent = `${p.name}: ${show(p.totals[i], stat)} in ${keyName(season[s])}`;
  }
  for (const r of rows) {
    const v = SIDES.map((s) => rate(state[s], r.i)),
      top = Math.max(...v) || 1;
    r.row.className = r.i === i ? 'on' : '';
    r.cells.forEach((c, j) => {
      c.textContent = v[j].toFixed(2);
      c.className = v[j] > v[1 - j] ? 'more' : '';
      c.style.setProperty('--w', `${(v[j] / top) * 100}%`);
    });
  }
  for (const s of SIDES) {
    const id = state[s].id;
    let d;
    try {
      d = await (full[id] ??= getJSON(`data/players/${id}.json`));
    } catch {
      delete full[id];
      continue;
    }
    if (mine !== turn) return;
    drawPlayer(
      pitches[s],
      d,
      d.seasons.findIndex((x) => x.key === season[s]),
      i,
      state.stat === 'xg',
    );
  }
}
for (const s of SIDES) {
  $(s).onchange = () => {
    state[s] = one(lists[season[s]], $(s).value);
    draw();
  };
  $(`${s}Season`).onchange = async () => {
    const was = state[s];
    season[s] = $(`${s}Season`).value;
    const players = await fill(s).catch(fail);
    state[s] = one(players, was.id) ?? players.find((p) => p.line === was.line) ?? players[0];
    draw();
  };
}
$('stat').onchange = () => {
  state.stat = $('stat').value;
  draw();
};
$('share').onclick = () => copyLink($('share'), {});
draw();
