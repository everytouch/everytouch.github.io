// The match as a wave, under the pitch. Each bar is one minute: the home team's attacks rise, the visitors' fall, and a taller bar came closer to a goal.
// It is also the timeline. A range input lies over it, so it can be dragged, pressed and used from the keyboard.
import { el } from './pitch.js';
import { h } from './site.js';
import { waves } from './danger.js';

const UP = 38, // the most a bar can rise, in pixels
  TOP = 9,
  FLOOR = TOP + UP * 2 + 1,
  H = FLOOR + 22,
  FULL = 0.4, // danger in one minute that fills the height. More is cut off
  tall = (v) => (v ? Math.max(1.5, Math.min(1, v / FULL) ** 0.8 * UP) : 0);

/** The marks under the wave: [[minute, time]]. Ninety minutes, or 120 when a final went to extra time. */
function minuteMarks(periods, narrow) {
  const from = [0, 45, 90, 105],
    list = periods.flatMap((p, i) => (i < 2 ? [0, 15, 30] : [0]).map((m) => [from[i] + m, p.start + m * 60]));
  const last = periods.at(-1);
  list.push(periods.length > 2 ? [120, last.start + 900] : [45 * periods.length, last.start + 2700]);
  // A match somebody tagged themselves can stop at any minute.
  return list.filter(([m, t]) => m % (periods.length > 2 && narrow ? 30 : 15) === 0 && t <= last.end + 60);
}

/** on: { seek(t), hint(t or null), clock(t) } */
export function createWave(holder, input, { attacks, clips, goals, match, colors, names }, on) {
  const bars = waves(attacks, match.duration),
    plot = h('div', { className: 'waveplot' });
  holder.prepend(plot);
  let W = 0,
    x = () => 0,
    clip,
    needle,
    marks = [];
  function build() {
    W = plot.clientWidth;
    if (!W) return;
    x = (t) => (t / match.duration) * W;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true' }),
      mid = TOP + UP,
      step = x(60),
      wide = Math.max(1.5, step - (step > 5 ? 2 : 1));
    clip = el('rect', { x: 0, y: 0, width: 0, height: H }, el('clipPath', { id: 'played' }, svg));
    const shape = (side, i) =>
      bars
        .map((b) => {
          const v = tall(b[side]),
            left = x(b.t) + (step - wide) / 2;
          return v
            ? `M${left.toFixed(1)} ${i ? mid + 1 : mid}v${((i ? 1 : -1) * v).toFixed(1)}h${wide.toFixed(1)}V${i ? mid + 1 : mid}z`
            : '';
        })
        .join('');
    ['home', 'away'].forEach((side, i) => {
      const d = shape(side, i);
      el('path', { d, fill: colors[i], class: 'rest' }, svg);
      el('path', { d, fill: colors[i], 'clip-path': 'url(#played)' }, svg);
    });
    el('line', { x1: 0, x2: W, y1: mid + 0.5, y2: mid + 0.5, class: 'level' }, svg);
    for (const p of match.periods.slice(0, -1))
      el('line', { x1: x(p.end), x2: x(p.end), y1: TOP, y2: FLOOR, class: 'half' }, svg);
    marks = clips.map((c) =>
      el(
        'rect',
        { x: x(c.from), y: FLOOR + 1, width: Math.max(3, x(c.to) - x(c.from)), height: 2.5, rx: 1, class: 'cut' },
        svg,
      ),
    );
    for (const g of goals) {
      const b = bars[Math.min(bars.length - 1, Math.floor(g.t / 60))],
        i = g.side === 'home' ? 0 : 1,
        y = i ? Math.min(FLOOR - 4, mid + 1 + tall(b.away)) : Math.max(TOP + 4, mid - tall(b.home));
      el('circle', { cx: x(g.t), cy: y, r: 4.5, fill: colors[i], class: 'goal' }, svg);
    }
    for (const [m, t] of minuteMarks(match.periods, W < 480))
      el(
        'text',
        { x: x(t), y: H - 3, 'text-anchor': m === 0 ? 'start' : x(t) > W - 16 ? 'end' : 'middle' },
        svg,
      ).textContent = `${m}'`;
    needle = el('line', { y1: 1, y2: FLOOR, class: 'needle' }, svg);
    plot.replaceChildren(svg, input);
  }
  let last = 0,
    playing = -1;
  const draw = (t, active = playing) => {
    last = t;
    playing = active;
    if (!needle) return;
    needle.setAttribute('x1', x(t));
    needle.setAttribute('x2', x(t));
    clip.setAttribute('width', x(t));
    marks.forEach((m, i) => m.classList.toggle('on', i === active));
  };
  new ResizeObserver(() => {
    if (plot.clientWidth !== W) {
      build();
      draw(last);
    }
  }).observe(plot);
  build();
  input.setAttribute('aria-label', `Match time. ${names[0]}’s attacks are above the line and ${names[1]}’s below`);
  input.oninput = () => on.seek(Number(input.value));
  input.onkeydown = (e) => {
    const by = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageUp: 60, PageDown: -60 }[e.key];
    if (!by) return;
    e.preventDefault();
    on.seek(last + by);
  };
  plot.onpointermove = (e) => {
    if (e.pointerType === 'mouse')
      on.hint(((e.clientX - plot.getBoundingClientRect().left) / plot.clientWidth) * match.duration);
  };
  plot.onpointerleave = () => on.hint(null);
  return { draw };
}
