// "What if": choose results of the games still to come, and the rest of the season is played again right here in the browser.
// The method is the one that made the table (odds.js), with the same ratings.
import { $, getJSON, param, setParams, sorry } from './site.js';
import { clubTag, ordinal, zoneAt } from './views.js';
import { chances, percent, seasonOdds } from './odds.js';
const league = document.documentElement.dataset.id,
  TIMES = 10000;
if ($('left')) start();

async function start() {
  const x = await getJSON(`data/now/${league}.json`).catch(() => {
    sorry($('ifPlaces'));
    throw new Error('no data');
  });
  const { clubs, left, ratings, rules } = x,
    n = clubs.length,
    names = clubs.map((c) => c.team),
    chosen = new Map(), // game number → 1 home win, 0 draw, -1 away win
    up = !!rules.up;
  const LINES = up
    ? [
        ['Promoted', 'promoted'],
        ['Straight up', 'up'],
        ['In the play-offs', 'off'],
        ['Down', 'down'],
      ]
    : [
        ['Champions', 'first'],
        [`Top ${rules.cup}`, 'cup'],
        ['Down', 'down'],
      ];
  let club = Math.max(0, names.indexOf(param('club'))),
    now = clubs, // the odds with the chosen results
    waiting = 0;
  $('club').value = names[club];

  function drawOdds() {
    const a = clubs[club],
      b = now[club],
      changed = chosen.size > 0,
      [word, key] = LINES[0],
      most = Math.max(0.12, ...a.places, ...b.places),
      does = up ? 'go up' : 'win the title';
    const v = b[key];
    $('ifTitle').textContent =
      v === 0
        ? `${a.team} never ${does}${changed ? ' with these results' : ''}`
        : v === 1
          ? `${a.team} always ${does} with these results`
          : `${a.team} ${does} in ${v < 0.01 ? 'fewer than 1' : v > 0.99 ? 'more than 99' : Math.round(v * 100)} of 100 endings${changed ? ' with these results' : ''}`;
    $('ifNote').textContent = changed
      ? `${chosen.size} ${chosen.size === 1 ? 'result' : 'results'} chosen. The rest of the season was played ${TIMES.toLocaleString('en-US')} times with ${chosen.size === 1 ? 'it' : 'them'}.`
      : 'Choose results below and the rest of the season is played again.';
    $('ifPlaces').innerHTML =
      `<div class="ifbars" role="img" aria-label="Chance of each finishing place. Most often ${ordinal(b.places.indexOf(Math.max(...b.places)) + 1)}">${b.places
        .map(
          (p, i) =>
            `<i class="${zoneAt(i + 1, n, rules)}" title="${ordinal(i + 1)}: ${percent(p)}"><u style="height:${((p / most) * 100).toFixed(1)}%"></u>${changed ? `<s style="bottom:${((a.places[i] / most) * 100).toFixed(1)}%"></s>` : ''}</i>`,
        )
        .join(
          '',
        )}</div><div class="barscale">${b.places.map((_, i) => `<span>${i === 0 || (i + 1) % 4 === 0 || i === n - 1 ? i + 1 : ''}</span>`).join('')}</div><p class="note">Finishing place, first to last${changed ? '. The thin line is the chance before' : ''}</p>`;
    const row = (label, p, q) =>
      `<tr><th scope="row">${label}</th><td>${p}</td>${changed ? `<td><b>${q}</b></td>` : ''}</tr>`;
    $('ifTable').innerHTML =
      `<thead><tr><th scope="col"><span class="hidden">Ending</span></th><th scope="col">As it stands</th>${changed ? '<th scope="col">With your results</th>' : ''}</tr></thead><tbody>${LINES.map(([label, k]) => row(label, percent(a[k]), percent(b[k]))).join('')}${row('Points at the end', Math.round(a.expect), Math.round(b.expect))}${row('In 8 of 10 endings', `${a.range[0]} to ${a.range[1]}`, `${b.range[0]} to ${b.range[1]}`)}</tbody>`;
    $('clear').hidden = !changed;
  }
  function drawGames() {
    const games = left
      .map(([h, a], i) => ({ h, a, i }))
      .filter((g) => g.h === club || g.a === club)
      .map((g) => {
        const [w, d, l] = chances(ratings, g.h, g.a);
        return { ...g, home: g.h === club, other: g.h === club ? g.a : g.h, p: g.h === club ? [w, d, l] : [l, d, w] };
      })
      .sort((a, b) => a.p[0] - b.p[0]);
    $('leftTitle').textContent = games.length
      ? `${games.length} ${games.length === 1 ? 'game' : 'games'} left for ${names[club]}`
      : `${names[club]} have played every game`;
    $('left').innerHTML = games
      .map((g) => {
        const set = chosen.get(g.i),
          mine = set === undefined ? null : g.home ? set : -set;
        return `<fieldset data-game="${g.i}" data-home="${g.home ? 1 : ''}"><legend>${clubTag(names[g.other])} <small>${g.home ? 'home' : 'away'}, ${ordinal(g.other + 1)}</small></legend><span class="wdl" role="img" aria-label="Win ${percent(g.p[0])}, draw ${percent(g.p[1])}, loss ${percent(g.p[2])}"><i class="w" style="flex-grow:${g.p[0].toFixed(3)}">${Math.round(g.p[0] * 100)}%</i><i class="d" style="flex-grow:${g.p[1].toFixed(3)}"></i><i class="l" style="flex-grow:${g.p[2].toFixed(3)}"></i></span><span class="pick">${[
          ['Win', 1],
          ['Draw', 0],
          ['Lose', -1],
        ]
          .map(([label, v]) => `<button type="button" data-v="${v}" aria-pressed="${mine === v}">${label}</button>`)
          .join('')}</span></fieldset>`;
      })
      .join('');
  }
  /** Plays the season again, just after the button has changed so the page never feels stuck. */
  function again() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      now = chosen.size
        ? seasonOdds({
            clubs,
            left: left.map(([h, a], i) => [h, a, chosen.get(i)]),
            ratings,
            rules,
            times: TIMES,
            seed: 7,
          })
        : clubs;
      drawOdds();
    }, 30);
  }
  $('left').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const box = b.closest('fieldset'),
      i = Number(box.dataset.game),
      v = Number(b.dataset.v) * (box.dataset.home ? 1 : -1),
      off = chosen.get(i) === v || (v === 0 && chosen.get(i) === 0);
    off ? chosen.delete(i) : chosen.set(i, v);
    for (const q of box.querySelectorAll('button')) q.setAttribute('aria-pressed', !off && q === b);
    again();
  };
  $('clear').onclick = () => {
    chosen.clear();
    drawGames();
    again();
    $('club').focus();
  };
  $('club').onchange = () => {
    club = names.indexOf($('club').value);
    setParams({ club: club ? names[club] : '' });
    drawOdds();
    drawGames();
  };
  drawOdds();
  drawGames();
}
