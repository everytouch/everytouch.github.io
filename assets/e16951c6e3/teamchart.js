// The team tracker's chart: a bar for every match (or every season, when there are too many matches), the running average on top, and a stretch of matches you can drag to choose.
import { lineColor, whose, years } from './clubs.js';
import { day } from './views.js';
import { mean } from './form.js';
import { el } from './pitch.js';
const nice = (span) => {
  const p = 10 ** Math.floor(Math.log10(span / 4)),
    f = span / 4 / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
};
export const amount = (v, stat) =>
  v === null
    ? '–'
    : `${stat.key === 'difference' ? `${v > 0 ? '+' : ''}${v.toFixed(stat.digits)}`.replace('-', '−') : v.toFixed(stat.digits)}${stat.unit ?? ''}`;
export function createTeamChart(holder, onPick) {
  let W = 0,
    view = null,
    drag = null;
  const tip = document.createElement('p');
  tip.className = 'tip';
  tip.hidden = true;
  function draw() {
    if (!view || !(W = holder.clientWidth)) return;
    const { rows, stat, from, to, line, rival, league, team } = view,
      n = rows.length,
      small = W < 620,
      L = small ? 34 : 44,
      R = small ? 10 : Math.max(118, 28 + 7.6 * Math.max(team.length, rival?.team.length ?? 0)),
      T = 14,
      B = 46,
      H = small ? 260 : 330,
      slot = (W - L - R) / n,
      x = (i) => L + slot * (i + 0.5),
      color = lineColor(team);
    const seasons = [
        ...Map.groupBy(
          rows.map((r, i) => i),
          (i) => rows[i].season,
        ),
      ].map(([season, list]) => ({
        season,
        a: list[0],
        b: list.at(-1),
        v: mean(rows.slice(list[0], list.at(-1) + 1), stat.key),
      })),
      wide = slot < 4 && seasons.length > 1;
    const values = rows.map((r) => r.v[stat.key] ?? null),
      all = [...(wide ? seasons.map((s) => s.v) : values), ...line, ...(rival?.line ?? []), league].filter(
        (v) => v != null,
      ),
      tight = stat.unit === '%' && Math.min(...all) > 20,
      low = tight ? Math.floor(Math.min(...all) / 10) * 10 : Math.min(0, ...all),
      high = Math.max(...all, low + 1),
      step = nice(high - low),
      floor = Math.floor(low / step + 1e-9) * step,
      top = Math.ceil(high / step - 1e-9) * step,
      y = (v) => T + (1 - (v - floor) / (top - floor)) * (H - T - B),
      base = y(Math.max(floor, 0));
    const svg = el('svg', {
      viewBox: `0 0 ${W} ${H}`,
      height: H,
      class: 'teamchart',
      role: 'img',
      'aria-label': `${stat.label} in each of ${whose(team)} ${n} matches${wide ? ', averaged by season' : ''}, with the running average.`,
    });
    el(
      'rect',
      {
        x: L + slot * from,
        y: 0,
        width: slot * (to - from + 1),
        height: H - 18,
        class: from || to < n - 1 ? 'chosen' : 'everything',
      },
      svg,
    );
    for (let v = floor; v <= top + 1e-9; v += step) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: Math.abs(v) < 1e-9 ? 'zero' : 'gridline' }, svg);
      el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent =
        `${Number(v.toFixed(2))}`.replace('-', '−') + (stat.unit ?? '');
    }
    let month = '',
      lastLabel = -99;
    const gap = Math.min(4, slot * 0.25);
    if (wide)
      for (const s of seasons) {
        const left = L + slot * s.a,
          width = slot * (s.b - s.a + 1);
        if (s.v !== null)
          for (const [a, b] of [[s.a, s.b]])
            for (const [p, q, inside] of [
              [a, Math.min(b, from - 1), false],
              [Math.max(a, from), Math.min(b, to), true],
              [Math.max(a, to + 1), b, false],
            ])
              if (q >= p) {
                const l = Math.max(L + slot * p, left + 1.5),
                  r = Math.min(L + slot * (q + 1), left + width - 1.5);
                if (r > l)
                  el(
                    'rect',
                    {
                      x: l,
                      width: r - l,
                      y: Math.min(y(s.v), base),
                      height: Math.abs(y(s.v) - base),
                      class: 'bar',
                      style: `fill:${color}${inside ? '' : ';opacity:.32'}`,
                    },
                    svg,
                  );
              }
        if (left - lastLabel > 50 && left + 48 < W) {
          lastLabel = left;
          el('text', { x: left + 2, y: H - 24 }, svg).textContent = years(s.season);
        }
      }
    else
      rows.forEach((r, i) => {
        const v = values[i],
          inside = i >= from && i <= to,
          h = v === null ? 0 : Math.abs(y(v) - base);
        if (h > 0)
          el(
            'rect',
            {
              x: x(i) - slot / 2 + gap / 2,
              width: slot - gap,
              y: Math.min(y(v), base),
              height: h,
              rx: Math.min(2, slot / 5),
              class: 'bar',
              style: `fill:${color}${inside ? '' : ';opacity:.32'}`,
            },
            svg,
          );
        const s = Math.min(18, slot - 2),
          g = el('g', { class: `res ${r.letter}${inside ? '' : ' out'}` }, svg);
        el('rect', { x: x(i) - s / 2, y: H - B + 8, width: s, height: small ? 12 : 18, rx: 2 }, g);
        if (slot > 15) el('text', { x: x(i), y: H - B + 21, 'text-anchor': 'middle' }, g).textContent = r.letter;
        const m = r.date.slice(0, 7);
        if (m !== month) {
          month = m;
          if (x(i) - lastLabel > 34) {
            lastLabel = x(i);
            el('text', { x: x(i) - slot / 2, y: H - 4 }, svg).textContent = day(r.date, { month: 'short' });
          }
        }
      });
    if (league !== null) el('line', { x1: L, x2: W - R, y1: y(league), y2: y(league), class: 'average' }, svg);
    const path = (list) =>
      list
        .map((v, i) => (v === null ? '' : `${list[i - 1] == null ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`))
        .join('');
    if (rival) {
      el('path', { d: path(rival.line), class: 'run halo' }, svg);
      el('path', { d: path(rival.line), class: 'run rival', style: `stroke:${rival.color}` }, svg);
    }
    el('path', { d: path(line), class: 'run halo' }, svg);
    el('path', { d: path(line), class: 'run mine' }, svg);
    if (!small) {
      const names = [
        [line.findLast((v) => v !== null), team, 'mine', 'var(--ink)'],
        [league, 'League average', ''],
        ...(rival ? [[rival.line.findLast((v) => v !== null), rival.team, 'mine', rival.color]] : []),
      ]
        .filter(([v]) => v != null)
        .map(([v, text, cls, dot]) => ({ y: y(v), text, cls, dot }))
        .sort((a, b) => a.y - b.y);
      names.forEach((q, i) => {
        if (i) q.y = Math.max(q.y, names[i - 1].y + 16);
      });
      for (const q of names) {
        const keyed = rival && q.dot;
        if (keyed) el('circle', { cx: W - R + 12, cy: q.y, r: 4, style: `fill:${q.dot}` }, svg);
        el('text', { x: W - R + (keyed ? 20 : 8), y: q.y + 4, class: q.cls }, svg).textContent = q.text;
      }
    }
    for (const i of [from, to + 1]) {
      const at = L + slot * i;
      el('line', { x1: at, x2: at, y1: 0, y2: H - 18, class: 'edge' }, svg);
      el('rect', { x: at - 4, y: (H - B) / 2 - 14, width: 8, height: 28, rx: 3, class: 'grip' }, svg);
    }
    const cursor = el('rect', { y: 0, width: slot, height: H - 18, class: 'cursor', visibility: 'hidden' }, svg);
    const index = (e) => {
        const b = svg.getBoundingClientRect();
        return Math.min(n - 1, Math.max(0, Math.floor((((e.clientX - b.left) / b.width) * W - L) / slot)));
      },
      px = (e) => {
        const b = svg.getBoundingClientRect();
        return ((e.clientX - b.left) / b.width) * W;
      };
    const point = (e) => {
      const i = index(e),
        r = rows[i],
        near = Math.min(Math.abs(px(e) - (L + slot * from)), Math.abs(px(e) - (L + slot * (to + 1)))) < 10;
      svg.style.cursor = near ? 'ew-resize' : 'crosshair';
      cursor.setAttribute('x', L + slot * i);
      cursor.setAttribute('visibility', 'visible');
      tip.textContent = `${day(r.date, seasons.length > 1 ? undefined : { month: 'short', day: 'numeric' })}: ${r.f}–${r.a} ${r.home ? 'v' : 'at'} ${r.other}. ${stat.label}: ${amount(r.v[stat.key] ?? null, { ...stat, digits: ['xg', 'xga'].includes(stat.key) ? 2 : stat.unit ? 1 : 0 })}`;
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(W - half, Math.max(half, x(i)))}px`;
      return i;
    };
    svg.onpointerdown = (e) => {
      const i = index(e),
        a = Math.abs(px(e) - (L + slot * from)),
        b = Math.abs(px(e) - (L + slot * (to + 1)));
      if (e.button) return;
      drag = { anchor: Math.min(a, b) < 10 ? (a < b ? to : from) : i, x: e.clientX, moved: false };
      holder.setPointerCapture(e.pointerId);
    };
    svg.onpointermove = point;
    svg.onpointerleave = () => {
      if (!drag) {
        tip.hidden = true;
        cursor.setAttribute('visibility', 'hidden');
      }
    };
    holder.onpointermove = (e) => {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.x) > 5) drag.moved = true;
      if (drag.moved) {
        const i = index(e);
        onPick(Math.min(drag.anchor, i), Math.max(drag.anchor, i), false);
      }
    };
    holder.onpointerup = holder.onpointercancel = () => {
      if (drag?.moved) {
        drag = null;
        onPick(view.from, view.to, true);
      }
      drag = null;
    };
    holder.replaceChildren(svg, tip);
  }
  new ResizeObserver(() => {
    if (holder.clientWidth !== W) draw();
  }).observe(holder);
  return {
    show(next) {
      view = next;
      if (!drag) tip.hidden = true;
      draw();
    },
  };
}
