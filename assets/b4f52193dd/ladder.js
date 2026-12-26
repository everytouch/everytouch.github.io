// Every English club's final place among the top 92, season by season. One club is picked out, the rest stay grey.
import { $, fullName, getJSON, lineColor, look, myClub, param, setParams, sorry } from './site.js';
import { ordinal } from './views.js';
import { el } from './pitch.js';
const NAMES = ['Premier League', 'Championship', 'League One', 'League Two'],
  holder = $('ladder'),
  d = await getJSON('data/ladder.json').catch(() => {
    sorry(holder);
    throw new Error('no data');
  }),
  clubs = Object.entries(d.clubs),
  N = d.sizes.length,
  season = (i) => `${d.first + i}/${String(d.first + i + 1).slice(2)}`;
const edges = (i) => d.sizes[i].reduce((a, n) => [...a, a.at(-1) + n], [0]),
  tier = (p, i) => (p ? edges(i).findIndex((e, k) => k && p <= e) - 1 : -1),
  join = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
const tip = document.createElement('p');
tip.className = 'tip';
tip.hidden = true;
let W = 0,
  picked = $('club').value,
  hover = null,
  lines = new Map(),
  mark;
const where = (p, i) =>
  p
    ? `${ordinal(p - edges(i)[tier(p, i)])} in ${tier(p, i) === 1 ? 'the Championship' : tier(p, i) ? NAMES[tier(p, i)] : 'the Premier League'}`
    : 'outside the top four divisions';
function paint() {
  for (const [c, n] of lines) {
    n.classList.toggle('on', c === picked);
    n.classList.toggle('near', c === hover && c !== picked);
    n.style.stroke = c === picked ? lineColor(c) : '';
  }
  for (const c of [hover, picked]) if (lines.has(c)) lines.get(c).parentNode.append(lines.get(c));
}
function build() {
  W = holder.clientWidth;
  if (!W) return;
  const small = W < 620,
    row = small ? 5.4 : 6.4,
    L = small ? 8 : 128,
    R = small ? 24 : 34,
    T = 6,
    H = T + 92 * row + 26,
    x = (i) => L + (i / (N - 1)) * (W - L - R) + (small ? 6 : 8),
    y = (p) => T + (p - 0.5) * row,
    path = (p) =>
      p.map((v, i) => (v ? `${i && p[i - 1] ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}` : '')).join('');
  const svg = el('svg', {
      viewBox: `0 0 ${W} ${H}`,
      height: H,
      class: 'placesChart ladderchart',
      role: 'img',
      'aria-label': `${fullName(picked)}: ${d.clubs[picked].map((p, i) => `${season(i)} ${where(p, i)}`).join('; ')}`,
    }),
    back = el('g', {}, svg),
    front = el('g', {}, svg),
    e = edges(0);
  NAMES.forEach((name, k) => {
    el(
      'rect',
      {
        x: small ? 0 : L - 12,
        y: T + e[k] * row,
        width: W - (small ? 0 : L - 12),
        height: (e[k + 1] - e[k]) * row,
        class: `tier t${k}`,
      },
      back,
    );
    if (!small) {
      const t = el('text', { x: L - 22, y: T + ((e[k] + e[k + 1]) / 2) * row, 'text-anchor': 'end' }, back);
      t.textContent = name;
      const r = el(
        'text',
        { x: L - 22, y: T + ((e[k] + e[k + 1]) / 2) * row + 16, 'text-anchor': 'end', class: 'range' },
        back,
      );
      r.textContent = `${ordinal(e[k] + 1)} to ${ordinal(e[k + 1])}`;
    }
  });
  for (let i = 0; i < N; i += small ? 5 : W < 900 ? 3 : 1)
    if (i === 0 || N - 1 - i >= (small ? 3 : W < 900 ? 2 : 0))
      el('text', { x: x(i), y: H - 7, 'text-anchor': i || !small ? 'middle' : 'start' }, back).textContent = season(i);
  lines = new Map(clubs.map(([c, p]) => [c, el('path', { d: path(p), class: 'place' }, front)]));
  if (small)
    NAMES.forEach((name, k) => {
      el('text', { x: 6, y: T + e[k] * row + 14, class: 'tiername' }, svg).textContent = name;
    });
  const mine = d.clubs[picked],
    g = el('g', { class: 'spots' }, svg),
    shown = mine.filter(Boolean),
    high = mine.indexOf(Math.min(...shown)),
    low = mine.lastIndexOf(Math.max(...shown));
  mine.forEach((p, i) => {
    if (p) el('circle', { cx: x(i), cy: y(p), r: small ? 3 : 4, class: 'spot', style: `fill:${lineColor(picked)}` }, g);
  });
  for (const i of new Set([high, low])) {
    const up = i === high;
    el(
      'text',
      { x: Math.min(W - 16, x(i)), y: y(mine[i]) + (up ? -10 : 19), 'text-anchor': 'middle', class: 'peak' },
      g,
    ).textContent = ordinal(mine[i]);
  }
  mark = el('circle', { r: 5, class: 'spot', visibility: 'hidden' }, svg);
  svg.onpointermove = (ev) => {
    const b = svg.getBoundingClientRect(),
      px = ((ev.clientX - b.left) / b.width) * W,
      py = ((ev.clientY - b.top) / b.height) * H,
      i = Math.min(N - 1, Math.max(0, Math.round(((px - x(0)) / (x(N - 1) - x(0))) * (N - 1)))),
      place = Math.min(92, Math.max(1, Math.round((py - T) / row + 0.5))),
      c = clubs.find(([, p]) => p[i] === place)?.[0];
    if (!c) return;
    hover = c;
    paint();
    mark.setAttribute('cx', x(i));
    mark.setAttribute('cy', y(place));
    mark.setAttribute('visibility', 'visible');
    mark.style.fill = lineColor(c);
    tip.textContent = `${c}, ${season(i)}: ${where(place, i)}`;
    tip.hidden = false;
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(W - half, Math.max(half, x(i)))}px`;
    tip.style.top = `${y(place) + (place < 8 ? 10 : -44)}px`;
  };
  svg.onpointerleave = () => {
    hover = null;
    tip.hidden = true;
    mark.setAttribute('visibility', 'hidden');
    paint();
  };
  svg.onclick = () => {
    if (hover) pick(hover);
  };
  holder.replaceChildren(svg, tip);
  paint();
}
/** The chosen club in words: its best and worst place, and how long it spent in each division. */
function say() {
  const p = d.clubs[picked],
    n = [0, 1, 2, 3].map((k) => p.filter((v, i) => tier(v, i) === k).length),
    out = p.filter((v) => !v).length,
    count = (k) => `${k} season${k === 1 ? '' : 's'}`;
  $('ladderTitle').textContent = fullName(picked);
  $('ladderNote').textContent =
    `${join([...n.map((k, i) => (k ? `${k === n.find(Boolean) && i === n.findIndex(Boolean) ? count(k) : k} in ${i === 1 ? 'the Championship' : i ? NAMES[i] : 'the Premier League'}` : '')), out ? `${out} outside the top four divisions` : ''].filter(Boolean))} since 2010.`;
  for (const b of document.querySelectorAll('.moves button')) b.setAttribute('aria-pressed', b.dataset.club === picked);
}
function pick(c) {
  picked = c;
  $('club').value = c;
  say();
  build();
  setParams({ club: c === d.climbs[0][0] ? '' : c });
}
$('club').onchange = () => pick($('club').value);
for (const id of ['climbs', 'falls'])
  $(id).onclick = (e) => {
    const c = e.target.closest('button')?.dataset.club;
    if (c) {
      pick(c);
      holder.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  };
const asked = [param('club'), myClub()].find((c) => d.clubs[c]);
if (asked) picked = asked;
$('club').value = picked;
say();
new ResizeObserver(() => {
  if (holder.clientWidth !== W) build();
}).observe(holder);
build();
