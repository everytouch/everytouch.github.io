// Expected goals through the match: one stepped line per team, with a dot for each goal.
import { el } from './pitch.js';
export function createRace(holder, tr, names, colors, onSeek) {
  const H = 300,
    L = 34,
    R = Math.max(128, 58 + 7.6 * Math.max(...names.map((n) => n.length))),
    T = 14,
    B = 26;
  let cursor,
    clip,
    W = 0,
    x = () => 0;
  const total = (side) => tr.shots.filter((s) => s.side === side).reduce((n, s) => n + s.xg, 0),
    top = Math.max(1, Math.ceil(Math.max(total('home'), total('away')) * 1.05 * 2) / 2);
  const inside = () => {
    const s = getComputedStyle(holder);
    return Math.round(holder.clientWidth - Number.parseFloat(s.paddingLeft) - Number.parseFloat(s.paddingRight));
  }; // the chart is drawn at its real size, so its text is too
  function build() {
    W = inside();
    if (!W) return;
    x = (t) => L + (t / tr.duration) * (W - L - R);
    const y = (v) => H - B - (v / top) * (H - T - B);
    const svg = el('svg', {
      viewBox: `0 0 ${W} ${H}`,
      height: H,
      class: 'race',
      role: 'img',
      'aria-label': `Expected goals: ${names[0]} ${total('home').toFixed(2)}, ${names[1]} ${total('away').toFixed(2)}`,
    });
    for (let v = 0; v <= top; v += top > 3 ? 1 : 0.5) {
      el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'gridline' }, svg);
      el('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg).textContent = v;
    }
    // Ninety minutes, or 120 when a final went to extra time.
    const periods = tr.data.match.periods,
      from = [0, 45, 90, 105],
      close = periods.length > 2 && W < 620 ? 30 : 15,
      ticks = periods.flatMap((p, i) => (i < 2 ? [0, 15, 30] : [0]).map((m) => [from[i] + m, p.start + m * 60])),
      last = periods.at(-1);
    ticks.push(periods.length > 2 ? [120, last.start + 900] : [45 * periods.length, last.start + 2700]);
    // A match somebody tagged themselves can stop at any minute.
    for (const [m, t] of ticks.filter(([m, t]) => m % close === 0 && t <= tr.duration + 1))
      el('text', { x: x(t), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = `${m}'`;
    for (const p of periods.slice(0, -1))
      el('line', { x1: x(p.end), x2: x(p.end), y1: T, y2: H - B, class: 'half' }, svg);
    clip = el('rect', { x: 0, y: 0, width: 0, height: H }, el('clipPath', { id: 'soFar' }, svg));
    const ends = ['home', 'away'].map((s) => y(total(s)));
    if (Math.abs(ends[0] - ends[1]) < 17) {
      const up = ends[0] <= ends[1] ? 0 : 1,
        mid = (ends[0] + ends[1]) / 2;
      ends[up] = mid - 8.5;
      ends[1 - up] = mid + 8.5;
    }
    ['home', 'away'].forEach((side, i) => {
      let sum = 0,
        d = `M${x(0)} ${y(0)}`;
      const goals = [];
      for (const s of tr.shots.filter((q) => q.side === side)) {
        d += `H${x(s.t)}`;
        sum += s.xg;
        d += `V${y(sum)}`;
        if (s.goal) goals.push([s, sum]);
      }
      d += `H${W - R}`;
      for (const [cls, extra] of [
        ['ghost', {}],
        ['', { 'clip-path': 'url(#soFar)' }],
      ])
        el('path', { d, class: `run ${cls}`, stroke: colors[i], ...extra }, svg);
      for (const [s, v] of goals) {
        const g = el('g', {}, svg);
        el('circle', { cx: x(s.t), cy: y(v), r: 5.5, fill: colors[i], class: 'goal' }, g);
        el('title', {}, g).textContent =
          `${tr.player(s.playerId).name} scored, ${tr.clockAt(s.t)}. Chance worth ${s.xg.toFixed(2)}`;
      }
      el('circle', { cx: W - R + 12, cy: ends[i], r: 4, fill: colors[i] }, svg);
      el('text', { x: W - R + 21, y: ends[i] + 4, class: 'end' }, svg).textContent =
        `${names[i]} ${total(side).toFixed(2)}`;
    });
    cursor = el('line', { y1: T - 6, y2: H - B, class: 'cursor' }, svg);
    svg.addEventListener('click', (e) => {
      const px = ((e.clientX - svg.getBoundingClientRect().left) / svg.clientWidth) * W;
      onSeek(Math.min(tr.duration, Math.max(0, ((px - L) / (W - L - R)) * tr.duration)));
    });
    holder.replaceChildren(svg);
  }
  let last = 0;
  const draw = (t) => {
    last = t;
    if (cursor) {
      cursor.setAttribute('x1', x(t));
      cursor.setAttribute('x2', x(t));
      clip.setAttribute('width', x(t));
    }
  };
  new ResizeObserver(() => {
    if (inside() !== W) {
      build();
      draw(last);
    }
  }).observe(holder);
  build();
  return { draw };
}
