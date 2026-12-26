// A season as a race: one line per club, showing its place after every matchweek. The lines grow up to a chosen week,
// with each club's name and points at the front of its line. One club is picked out in its own color.
import { lineColor, look } from './clubs.js';
import { ordinal } from './views.js';
import { el, textWidth } from './pitch.js';
/** zones: [[class, first place, last place], …]. points: Map of club → points after each week. */
export function createRace(holder, onPick) {
  const tip = document.createElement('p');
  tip.className = 'tip';
  tip.hidden = true;
  let d = null,
    W = 0,
    week = 1,
    picked = '',
    hover = null,
    parts = null,
    g = null;
  const near = () => {
    for (const [name, p] of parts.clubs) {
      const on = name === picked,
        close = name === hover && !on;
      for (const n of [p.line, p.label]) {
        n.classList.toggle('on', on);
        n.classList.toggle('near', close);
      }
      p.line.style.stroke = on ? lineColor(name) : '';
    }
    for (const name of [hover, picked]) {
      const p = parts.clubs.get(name);
      if (p) p.line.parentNode.append(p.line);
    }
  };
  /** Moves the front of the race. The week may lie between two whole ones while the season plays. */
  function front() {
    const a = Math.floor(week),
      b = Math.min(d.weeks, a + 1),
      part = week - a,
      x = g.x(week);
    parts.clip.setAttribute('width', Math.max(0, x));
    parts.edge.setAttribute('x1', x);
    parts.edge.setAttribute('x2', x);
    for (const c of d.clubs) {
      const p = parts.clubs.get(c.team),
        from = c.places[a - 1],
        to = c.places[b - 1],
        y = g.y(from + (to - from) * (part * part * (3 - 2 * part)));
      p.label.setAttribute('transform', `translate(${(x + 9).toFixed(1)} ${(y + 4).toFixed(1)})`);
      if (p.shown !== a) {
        p.points.textContent = d.points.get(c.team)[a - 1];
        p.shown = a;
      }
      if (c.team === picked) {
        parts.dot.setAttribute('cx', x);
        parts.dot.setAttribute('cy', g.y(from + (to - from) * part));
        parts.dot.style.fill = lineColor(picked);
      }
    }
  }
  function build() {
    W = holder.clientWidth;
    if (!W || !d) return;
    const small = W < 620,
      N = d.clubs.length,
      row = small ? 18 : 20,
      L = 28,
      R = small ? 74 : Math.max(160, Math.ceil(Math.max(...d.clubs.map((c) => textWidth(c.team)))) + 62),
      T = 4,
      H = T + row * N + 24,
      x = (w) => L + ((w - 1) / (d.weeks - 1)) * (W - L - R),
      y = (p) => T + (p - 0.5) * row;
    g = { x, y, row, R, T, N };
    const svg = el('svg', {
        viewBox: `0 0 ${W} ${H}`,
        height: H,
        class: 'placesChart racechart',
        role: 'img',
        'aria-label': `Place of every club after each matchweek. ${picked} finished ${ordinal(d.clubs.findIndex((c) => c.team === picked) + 1)}.`,
      }),
      back = el('g', {}, svg);
    for (const [zone, from, to] of d.zones)
      el(
        'rect',
        { x: L - 4, y: y(from) - row / 2, width: W - L + 4, height: row * (to - from + 1), class: `band ${zone}` },
        back,
      );
    for (const p of [1, ...d.zones.flatMap(([, a, b]) => [a, b]), Math.round(N / 2), N].filter(
      (v, i, all) => all.indexOf(v) === i,
    ))
      el('text', { x: L - 9, y: y(p) + 4, 'text-anchor': 'end' }, back).textContent = p;
    const step = small ? 10 : 5;
    for (let w = step; w <= d.weeks; w += step)
      if (d.weeks - w >= step * 0.6 || w === d.weeks) {
        el('line', { x1: x(w), x2: x(w), y1: T, y2: H - 22, class: 'gridline' }, back);
        el('text', { x: x(w), y: H - 5, 'text-anchor': 'middle' }, back).textContent = w;
      }
    el('text', { x: L, y: H - 5 }, back).textContent = small ? '1' : 'Week 1';
    const id = 'racefront',
      defs = el('defs', {}, svg),
      clip = el('rect', { x: 0, y: 0, width: 0, height: H }, el('clipPath', { id }, defs)),
      lines = el('g', { 'clip-path': `url(#${id})` }, svg),
      edge = el('line', { y1: T, y2: H - 22, class: 'edge' }, svg),
      names = el('g', {}, svg),
      clubs = new Map();
    for (const c of d.clubs) {
      const line = el(
          'path',
          {
            d: c.places.map((p, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(p).toFixed(1)}`).join(''),
            class: 'place',
          },
          lines,
        ),
        label = el('g', { class: 'club' }, names);
      el('text', {}, label).textContent = small ? look(c.team)[0] : c.team;
      clubs.set(c.team, {
        line,
        label,
        points: el('text', { x: R - 14, 'text-anchor': 'end', class: 'pts' }, label),
        shown: 0,
      });
    }
    parts = { clip, edge, clubs, dot: el('circle', { r: 5, class: 'spot' }, svg) };
    svg.onpointermove = (e) => {
      const b = svg.getBoundingClientRect(),
        px = ((e.clientX - b.left) / b.width) * W,
        py = ((e.clientY - b.top) / b.height) * H,
        now = Math.floor(week),
        w = Math.min(now, Math.max(1, Math.round(((px - L) / (W - L - R)) * (d.weeks - 1)) + 1)),
        place = Math.min(N, Math.max(1, Math.round((py - T) / row + 0.5))),
        c = d.clubs.find((q) => q.places[w - 1] === place);
      if (!c) return;
      hover = c.team;
      near();
      tip.textContent = `${c.team}: ${ordinal(place)} after matchweek ${w}, ${d.points.get(c.team)[w - 1]} points`;
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(W - half, Math.max(half, px > x(now) + 4 ? x(now) : x(w)))}px`;
      tip.style.top = `${y(place) + (place < 4 ? 14 : -44)}px`;
    };
    svg.onpointerleave = () => {
      hover = null;
      tip.hidden = true;
      near();
    };
    svg.onclick = () => {
      if (hover) onPick(hover);
    };
    holder.replaceChildren(svg, tip);
    near();
    front();
  }
  new ResizeObserver(() => {
    if (holder.clientWidth !== W) build();
  }).observe(holder);
  return {
    show(data, at, club) {
      d = data;
      week = at;
      picked = club;
      hover = null;
      tip.hidden = true;
      build();
    },
    at(w) {
      week = w;
      if (parts) front();
    },
    pick(club) {
      picked = club;
      if (parts) {
        near();
        front();
      }
    },
  };
}
