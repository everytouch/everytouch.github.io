// League place after every matchweek: one line per club, with one picked out in its color.
import { lineColor, look } from './clubs.js';
import { ordinal } from './views.js';
import { el, textWidth } from './pitch.js';
export function createPlaces(holder, clubs, picked, onPick) {
  let W = 0,
    lines = new Map(),
    dot,
    tip,
    hover = null;
  const weeks = clubs[0].places.length,
    N = clubs.length,
    every = (n, step) =>
      [1, ...Array.from({ length: Math.floor((n - 2) / step) }, (_, i) => (i + 1) * step), n].filter(
        (v, i, all) => all.indexOf(v) === i,
      );
  function paint() {
    for (const [name, { g, label }] of lines) {
      const on = name === picked,
        near = name === hover;
      for (const n of [g, label]) {
        n.classList.toggle('on', on);
        n.classList.toggle('near', near && !on);
      }
      g.style.stroke = on ? lineColor(name) : '';
    }
    for (const name of [hover, picked]) if (name) lines.get(name).g.parentNode.append(lines.get(name).g);
  }
  function build() {
    W = holder.clientWidth;
    if (!W) return;
    const small = W < 620,
      row = small ? 17 : 19,
      L = 28,
      R = small ? 42 : Math.max(104, Math.ceil(Math.max(...clubs.map((c) => textWidth(c.team)))) + 16),
      T = 12,
      H = T + row * N + 22,
      x = (w) => L + ((w - 1) / (weeks - 1)) * (W - L - R),
      y = (p) => T + (p - 0.5) * row;
    const svg = el('svg', {
        viewBox: `0 0 ${W} ${H}`,
        height: H,
        class: 'placesChart',
        role: 'img',
        'aria-label': `League place after each matchweek. ${picked} finished ${ordinal(clubs.findIndex((c) => c.team === picked) + 1)}.`,
      }),
      back = el('g', {}, svg),
      front = el('g', {}, svg),
      names = el('g', {}, svg);
    lines = new Map();
    for (const p of every(N, 5)) {
      el('line', { x1: L, x2: W - R, y1: y(p), y2: y(p), class: 'gridline' }, back);
      el('text', { x: L - 8, y: y(p) + 4, 'text-anchor': 'end' }, back).textContent = p;
    }
    for (const w of every(weeks, small ? 10 : 5))
      el('text', { x: x(w), y: H - 4, 'text-anchor': 'middle' }, back).textContent = w === 1 ? 'Week 1' : w;
    for (const c of clubs) {
      const g = el(
          'path',
          { d: c.places.map((p, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(p)}`).join(''), class: 'place' },
          front,
        ),
        label = el('text', { x: W - R + 10, y: y(c.places.at(-1)) + 4, class: 'club' }, names);
      label.textContent = small ? look(c.team)[0] : c.team;
      label.onclick = () => onPick?.(c.team);
      lines.set(c.team, { g, label });
    }
    dot = el('circle', { r: 5, class: 'spot', visibility: 'hidden' }, svg);
    tip = document.createElement('p');
    tip.className = 'tip';
    tip.hidden = true;
    const near = (e) => {
      const b = svg.getBoundingClientRect(),
        px = ((e.clientX - b.left) / b.width) * W,
        py = ((e.clientY - b.top) / b.height) * H;
      if (px > W - R + 4) return [clubs[Math.min(N - 1, Math.max(0, Math.round((py - T) / row - 0.5)))], weeks];
      const w = Math.min(weeks, Math.max(1, Math.round(((px - L) / (W - L - R)) * (weeks - 1)) + 1)),
        place = Math.min(N, Math.max(1, Math.round((py - T) / row + 0.5)));
      return [clubs.find((c) => c.places[w - 1] === place), w];
    };
    svg.onpointermove = (e) => {
      const [c, w] = near(e),
        p = c.places[w - 1];
      hover = c.team;
      paint();
      dot.setAttribute('cx', x(w));
      dot.setAttribute('cy', y(p));
      dot.setAttribute('visibility', 'visible');
      dot.style.fill = lineColor(c.team);
      tip.textContent = `${c.team}: ${ordinal(p)} after matchweek ${w}`;
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(W - half, Math.max(half, x(w)))}px`;
      tip.style.top = `${y(p) + (p < 4 ? 14 : -40)}px`;
    };
    svg.onpointerleave = () => {
      hover = null;
      tip.hidden = true;
      dot.setAttribute('visibility', 'hidden');
      paint();
    };
    svg.onclick = (e) => onPick?.(near(e)[0].team);
    holder.replaceChildren(svg, tip);
    paint();
  }
  new ResizeObserver(() => {
    if (holder.clientWidth !== W) build();
  }).observe(holder);
  build();
  return {
    pick(name) {
      picked = name;
      build();
    },
  };
}
