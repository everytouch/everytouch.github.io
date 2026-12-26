// The goalkeeper report: one game, or all of them together. The numbers come from web/goalkeeper.js.
import { $, getJSON, param, ready, setParams, sorry } from './site.js';
import { day, esc } from './views.js';
import { all } from './locker.js';
import { save, toCSV } from './csv.js';
import { WHAT, chance, far, long, readGame, report, saved, says, toTable } from './goalkeeper.js';
import { goalSheet, halfSheet, kickSheet, goalParts } from './goaldraw.js';

const example = param('example') === '1';
try {
  const [model, kept] = await Promise.all([
      getJSON('data/goalkeeper.json'),
      example
        ? getJSON('data/goalkeeper-example.json')
        : all('goalkeeper').then(
            (l) => l.map((r) => r.game),
            () => [],
          ),
    ]),
    games = kept.map(readGame).sort((a, b) => a.date.localeCompare(b.date));
  if (games.length) show(model, games);
  else {
    $('report').hidden = true;
    $('none').hidden = false;
  }
} catch (e) {
  console.error(e);
  sorry($('says'));
}

function show(model, games) {
  const pick = $('game'),
    m = (n) => `${Math.round(n)}\u00a0m`,
    pc = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–'),
    word = (l, k) => l.find(([x]) => x === k)?.[1].toLowerCase(),
    head = (...l) => `<thead><tr>${l.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead>`,
    row = (name, ...l) => `<tr><th scope="row">${name}</th>${l.map((x) => `<td>${x}</td>`).join('')}</tr>`;
  pick.innerHTML = `${games.length > 1 ? `<option value="">All ${games.length} games</option>` : ''}${[...games]
    .reverse()
    .map(
      (g) =>
        `<option value="${esc(g.id)}">${g.date ? `${day(g.date, { day: 'numeric', month: 'short' })}, ` : ''}${esc(g.against)}</option>`,
    )
    .join('')}`;
  pick.value = games.some((g) => g.id === param('game')) ? param('game') : games.length > 1 ? '' : games[0].id;
  $('sampleNote').hidden = !example;
  const chosen = () => (pick.value ? games.filter((g) => g.id === pick.value) : games);

  function draw() {
    const list = chosen(),
      r = report(list, model),
      names = [...new Set(list.map((g) => g.keeper).filter(Boolean))],
      who = names.length === 1 ? names[0] : '',
      dates = list.map((g) => g.date).filter(Boolean),
      long_ = { day: 'numeric', month: 'long', year: 'numeric' };
    $('name').textContent = who || 'Goalkeeper';
    $('about').textContent =
      list.length === 1
        ? `Against ${list[0].against}${dates[0] ? `, ${day(dates[0], long_)}` : ''}`
        : `${list.length} games${dates.length > 1 ? `, ${day(dates[0], { day: 'numeric', month: 'long' })} to ${day(dates.at(-1), long_)}` : ''}`;
    document.title = `${who || 'Goalkeeper'}, report: Every Touch`;
    $('change').hidden = example || list.length > 1;
    $('change').href = `/analysis/goalkeeper/log/?game=${encodeURIComponent(list[0].id)}`;
    $('says').innerHTML = says(r, who)
      .map((s) => `<li>${esc(s)}</li>`)
      .join('');

    // ---------- Shots ----------
    const tip = (s) =>
        `Minute ${s.minute}, ${word(WHAT.shot.hows, s.how)}${s.how === 'penalty' ? '' : ` from ${m(far(s))}`}: ${word(WHAT.shot.ends, s.end)}. Professionals let in ${Math.round(chance(model, s) * 100)}% of these.`,
      shots = r.shots.map((s, n) => ({ ...s, n, tip: tip(s) })),
      line = (b) => [b.n, b.saves, b.n ? pc(b.saves, b.n) : '–', b.n ? pc(b.n - b.usual, b.n) : '–'];
    $('shotBox').hidden = !r.n;
    $('wentSaid').textContent = 'Seen from the pitch. A filled circle is a goal, a ring is a save.';
    $('shotSaid').textContent = 'The goal is at the top. Press a shot for its details.';
    // A press on a shot says what it was and marks it on both pictures.
    $('shotBox').onclick = (e) => {
      const { n } = e.target.dataset;
      if (n === undefined) return;
      e.target.closest('.panel').querySelector('header .note').textContent = shots[n].tip;
      for (const c of $('shotBox').querySelectorAll('[data-n]')) c.classList.toggle('on', c.dataset.n === n);
    };
    $('goal').innerHTML = goalSheet(shots, { label: `${r.n} shots on target, seen from the pitch`, thirds: true });
    $('parts').innerHTML = goalParts(r.parts, 'Saves in each part of the goal, seen from the pitch');
    $('from').innerHTML = halfSheet(shots, { label: 'Where the shots on target came from' });
    $('bands').innerHTML =
      `${head('From', 'On target', 'Saved', 'Share', 'Usual')}<tbody>${r.bands.map((b) => row(b.name, ...line(b))).join('')}${r.penalties.n ? row('Penalties', ...line(r.penalties)) : ''}</tbody>`;
    $('endBox').hidden = !r.saves;
    $('ends').innerHTML = `<tbody>${WHAT.shot.ends
      .filter(saved_)
      .map(([k, w]) => row(w, r.ends[k], pc(r.ends[k], r.saves)))
      .join('')}</tbody>`;

    // ---------- The rest ----------
    $('kickBox').hidden = !r.kicks.length;
    $('kickNote').textContent = `Kicking to the right. A solid line found a teammate, a dashed one was lost.`;
    $('flights').innerHTML = kickSheet(
      r.kicks.map((k) => ({
        ...k,
        tip: `Minute ${k.minute}, ${word(WHAT.kick.hows, k.how)}, ${m(long(k))}: ${word(WHAT.kick.ends, k.end)}`,
      })),
      { label: `${r.kicks.length} kicks and throws` },
    );
    $('kinds').innerHTML =
      `${head('Kind', 'Number', 'Length', 'Found a teammate', 'Professionals')}<tbody>${r.kinds.map((k) => row(k.name, k.n, m(k.metres), pc(k.found, k.n), k.usual === null ? '–' : pc(k.usual, 1))).join('')}</tbody>`;
    $('crossBox').hidden = !r.crosses.n;
    $('crosses').innerHTML = `<tbody>${r.crosses.ends.map(([w, n]) => row(w, n)).join('')}</tbody>`;
    $('offBox').hidden = !r.offs.n;
    $('offs').innerHTML =
      `${head('Kind', 'Came out', 'Won it')}<tbody>${r.offs.kinds.map((k) => row(k.name, k.n, k.won)).join('')}</tbody>`;
    $('gamesBox').hidden = list.length < 2;
    $('games').innerHTML = `${head('Against', 'Date', 'On target', 'Saved', 'Let in', 'Usual goals')}<tbody>${r.games
      .map((g) =>
        row(
          `<a class="link" href="?${example ? 'example=1&amp;' : ''}game=${encodeURIComponent(g.game.id)}">${esc(g.game.against)}</a>`,
          g.game.date ? day(g.game.date, { day: 'numeric', month: 'short' }) : '–',
          g.n,
          g.saves,
          g.goals,
          g.usual.toFixed(1),
        ),
      )
      .join('')}</tbody><tfoot>${row(`All ${list.length}`, '', r.n, r.saves, r.goals, r.usual.toFixed(1))}</tfoot>`;
  }
  const saved_ = ([k]) => saved({ end: k });
  pick.onchange = () => {
    setParams({ game: pick.value });
    draw();
  };
  $('save').onclick = () => {
    const list = chosen();
    save(
      `Goalkeeper ${list.length === 1 ? `against ${list[0].against}` : `${list.length} games`}.csv`,
      toCSV(toTable(list, model)),
    );
  };
  $('print').onclick = () => print();
  draw();
  ready($('says'));
}
