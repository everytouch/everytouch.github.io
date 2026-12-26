// Find a player: say what matters, and every player in that position is put in order of how well they fit.
import { $, getJSON, leagueName, param, plain, setParams, sorry } from './site.js';
import { clubTag, esc } from './views.js';
import { QUALITIES } from './measure.js';
import {
  PLURAL,
  POSITIONS,
  SHAKY,
  WISHES,
  WORDS,
  ageOf,
  openPeople,
  quality,
  shortlist,
  toggleShort,
  wishRow,
  written,
} from './people.js';
import { save, toCSV } from './csv.js';

const file = await getJSON('data/scout/players.json').catch(() => null),
  STEP = 25;
if (!file) sorry($('found'));
else start(openPeople(file));

function start(book) {
  const asked = POSITIONS.includes(param('pos')) ? param('pos') : 'Center forward',
    state = { pos: asked, wish: { ...Object.values(WISHES[asked])[0] }, shown: STEP, short: param('list') === '1' };
  const given = (param('want') ?? '')
    .split('.')
    .map((x) => x.match(/^([a-z]+)([123])$/))
    .filter((x) => x && quality(x[1]));
  if (given.length) state.wish = Object.fromEntries(given.map((x) => [x[1], Number(x[2])]));
  $('pos').value = state.pos;
  for (const id of ['league', 'age', 'foot', 'minutes'])
    if ([...$(id).options].some((o) => o.value === param(id))) $(id).value = param(id) ?? '';

  const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => a[k] === b[k]);
  function fillWishes() {
    const all = Object.entries(WISHES[state.pos]),
      on = all.find(([, w]) => same(w, state.wish))?.[0];
    $('wish').innerHTML =
      all.map(([n]) => `<option${n === on ? ' selected' : ''}>${n}</option>`).join('') +
      `<option value=""${on ? ' hidden' : ' selected'}>Your own mix</option>`;
  }
  function drawWish() {
    fillWishes();
    $('weights').innerHTML = Object.entries(state.wish)
      .map(([k, w]) => wishRow(k, w))
      .join('');
    $('add').innerHTML = `<option value="">Add something…</option>${[...new Set(QUALITIES.map((q) => q.group))]
      .map(
        (g) =>
          `<optgroup label="${g}">${QUALITIES.filter((q) => q.group === g && !state.wish[q.key])
            .map((q) => `<option value="${q.key}">${q.label}</option>`)
            .join('')}</optgroup>`,
      )
      .join('')}`;
  }
  const filtered = () => {
    const [league, foot] = [$('league').value, $('foot').value],
      age = Number($('age').value) || 99,
      minutes = Number($('minutes').value),
      name = plain($('name').value.trim()),
      mine = new Set(shortlist());
    return book.players
      .filter(
        (p) =>
          (state.short ? mine.has(p.i) : p.p === state.pos) &&
          (!league || p.c === league) &&
          (!foot || p.foot === foot || p.foot === 'both') &&
          (age === 99 || (ageOf(p.born) ?? 99) <= age) &&
          p.m >= minutes &&
          (!name || plain(`${p.n} ${p.full}`).includes(name)),
      )
      .map((p) => ({ p, fit: book.fit(p, state.wish) }))
      .sort((a, b) => b.fit - a.fit || a.p.n.localeCompare(b.p.n));
  };
  function draw() {
    const list = filtered(),
      keys = Object.keys(state.wish),
      mine = new Set(shortlist());
    $('found').tHead.innerHTML =
      `<tr><th scope="col">Player</th><th scope="col">Age</th><th scope="col">Fit</th>${keys.map((k) => `<th scope="col" title="${esc(quality(k).help)}">${quality(k).label}</th>`).join('')}</tr>`;
    $('found').tBodies[0].innerHTML = list
      .slice(0, state.shown)
      .map(
        ({ p, fit }, i) =>
          `<tr><th scope="row"><button type="button" class="star" data-id="${p.i}" aria-pressed="${mine.has(p.i)}" aria-label="${esc(p.n)} on the shortlist">${mine.has(p.i) ? '★' : '☆'}</button><small class="rank">${i + 1}</small><span><a href="/analysis/player/?id=${p.i}">${esc(p.n)}</a><small>${clubTag(esc(p.t[0]), 14)}${state.short ? `, ${p.p.toLowerCase()}` : ''}</small></span></th><td>${ageOf(p.born) ?? '–'}</td><td class="fit"><b>${Math.round(fit)}</b><i style="--w:${fit.toFixed(0)}%"></i></td>${keys
            .map((k) => {
              const t = book.percentile(p, k);
              return `<td class="shade" style="--p:${(t / 100).toFixed(2)}" title="Better than ${Math.round(t)}% of ${PLURAL(p.p).toLowerCase()}">${written(quality(k), book.value(p, k))}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');
    $('more').parentElement.hidden = state.shown >= list.length;
    const shaky = keys.filter((k) => book.steady[k] < SHAKY);
    $('count').textContent = list.length
      ? state.short
        ? `${list.length} on your shortlist, compared with players in their own position.`
        : `${list.length} of ${book.size(state.pos)} ${PLURAL(state.pos).toLowerCase()}, best fit first. A brighter square is better for that position.${shaky.length ? ` ${shaky.map((k) => quality(k).label).join(' and ')} changes a lot from game to game, so do not lean on it.` : ''}`
      : state.short
        ? 'Your shortlist is empty. Press a star to add a player.'
        : 'Nobody fits these limits. Try a higher age or fewer minutes.';
    $('shortCount').textContent = mine.size;
    $('found').hidden = !list.length;
    setParams({
      pos: state.pos === 'Center forward' ? '' : state.pos,
      want: same(state.wish, Object.values(WISHES[state.pos])[0])
        ? ''
        : Object.entries(state.wish)
            .map(([k, w]) => k + w)
            .join('.'),
      league: $('league').value,
      age: $('age').value,
      foot: $('foot').value,
      minutes: $('minutes').value === '900' ? '' : $('minutes').value,
      list: state.short ? '1' : '',
    });
  }
  const again = () => {
    state.shown = STEP;
    draw();
  };
  $('pos').onchange = () => {
    state.pos = $('pos').value;
    state.wish = { ...Object.values(WISHES[state.pos])[0] };
    drawWish();
    again();
  };
  $('wish').onchange = () => {
    if (!$('wish').value) return;
    state.wish = { ...WISHES[state.pos][$('wish').value] };
    drawWish();
    again();
  };
  $('weights').oninput = (e) => {
    const k = e.target.dataset.key;
    state.wish[k] = Number(e.target.value);
    e.target.setAttribute('aria-valuetext', WORDS[state.wish[k]]);
    e.target.closest('li').querySelector('i').textContent = WORDS[state.wish[k]];
    fillWishes();
    draw();
  };
  $('weights').onclick = (e) => {
    const k = e.target.dataset.drop;
    if (!k || Object.keys(state.wish).length === 1) return;
    delete state.wish[k];
    drawWish();
    again();
    $('add').focus();
  };
  $('add').onchange = () => {
    if (!$('add').value) return;
    if (Object.keys(state.wish).length >= 7) $('count').textContent = 'Seven is the most. Leave one out first.';
    else {
      state.wish[$('add').value] = 2;
      drawWish();
      again();
    }
    $('add').value = '';
  };
  for (const id of ['league', 'age', 'foot', 'minutes']) $(id).onchange = again;
  $('name').oninput = again;
  for (const r of document.querySelectorAll('[name=who]')) {
    r.checked = (r.value === 'short') === state.short;
    r.onchange = () => {
      state.short = r.value === 'short';
      again();
    };
  }
  $('found').onclick = (e) => {
    const b = e.target.closest('.star');
    if (!b) return;
    const on = toggleShort(Number(b.dataset.id));
    b.setAttribute('aria-pressed', on);
    b.textContent = on ? '★' : '☆';
    $('shortCount').textContent = shortlist().length;
    if (state.short) draw();
  };
  $('more').onclick = () => {
    state.shown += STEP * 2;
    draw();
  };
  $('save').onclick = () => {
    const keys = QUALITIES.map((q) => q.key),
      list = filtered();
    save(
      `${state.short ? 'Shortlist' : `${PLURAL(state.pos)}, best fit first`} 2017-18.csv`,
      toCSV([
        [
          'Player',
          'Club',
          'League',
          'Position',
          'Age on June 30, 2018',
          'Foot',
          'Height (cm)',
          'Minutes',
          'Goals',
          'Assists',
          'Fit (0 to 100)',
          ...QUALITIES.flatMap((q) => [`${q.label}${q.share ? ' (%)' : ' per 90'}`, `${q.label}, percentile`]),
        ],
        ...list.map(({ p, fit }) => [
          p.full || p.n,
          p.t.join(' / '),
          leagueName(p.c),
          p.p,
          ageOf(p.born),
          p.foot,
          p.cm,
          p.m,
          p.g,
          p.as,
          Math.round(fit),
          ...keys.flatMap((k) => [book.value(p, k), Math.round(book.percentile(p, k))]),
        ]),
        [],
        ['Data: Pappalardo and others, 2019, from Wyscout, CC BY 4.0. Measured by everytouch.github.io'],
      ]),
    );
  };
  drawWish();
  draw();
}
document.querySelector('form.asks, form.asksbox').addEventListener('submit', (e) => e.preventDefault()); // Enter in a box must not reload the page
