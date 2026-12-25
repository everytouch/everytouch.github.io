// The danger map: the pitch as a landscape, and a pass to drag across it.
import { $, h, getJSON, sorry } from './site.js';
import { createPitch, el } from './pitch.js';
import { openDanger } from './danger.js';
import { chance } from './moments.js';

const LINES = [0.02, 0.05, 0.1, 0.2],
  EXAMPLES = [
    ['Safe pass at the back', [30, 28], [28, 52]],
    ['Pass into the box', [84, 24], [106, 34]],
    ['Cross', [108, 6], [113, 41]],
    ['Cut back', [115, 28], [107, 41]],
  ];
const danger = await getJSON('data/danger.json').then(openDanger, () => null);
if (danger) start();
else sorry($('dangerPitch'));

/** Where the map crosses one level, as short pieces of line: the same idea as height lines on a hiking map. */
function contour(level) {
  const step = 1,
    out = [];
  for (let x = 0; x < 120; x += step)
    for (let y = 0; y < 80; y += step) {
      const corners = [
          [x, y],
          [x + step, y],
          [x + step, y + step],
          [x, y + step],
        ],
        v = corners.map(([a, b]) => danger.at(a, b) - level),
        cuts = [];
      corners.forEach((c, i) => {
        const j = (i + 1) % 4;
        if (v[i] > 0 !== v[j] > 0) {
          const f = v[i] / (v[i] - v[j]);
          cuts.push([c[0] + (corners[j][0] - c[0]) * f, c[1] + (corners[j][1] - c[1]) * f]);
        }
      });
      for (let i = 0; i + 1 < cuts.length; i += 2)
        out.push(`M${cuts[i].map((n) => n.toFixed(2))}L${cuts[i + 1].map((n) => n.toFixed(2))}`);
    }
  return out.join('');
}

function start() {
  const pitch = createPitch(
      $('dangerPitch'),
      'The pitch, brighter where goals come from. The team attacks to the right.',
    ),
    { svg } = pitch,
    values = [];
  for (let j = 0; j < 40; j++)
    for (let i = 0; i < 60; i++) values.push(Math.sqrt(Math.max(0, danger.at(i * 2 + 1, j * 2 + 1) - 0.006)));
  pitch.picture({ values }, 0.62);
  const hills = el('g', { class: 'hills' }, svg);
  for (const level of LINES) {
    el('path', { d: contour(level) }, hills);
    const y = { 0.02: 64, 0.05: 57, 0.1: 50.5, 0.2: 45 }[level];
    let x = 60;
    while (x < 119 && danger.at(x, y) < level) x += 0.5;
    if (x < 118) el('text', { x: x + 0.6, y }, hills).textContent = `1 in ${1 / level}`;
  }
  svg.prepend(el('defs'));
  svg.firstChild.innerHTML =
    '<marker id="tip" viewBox="-1 -1 8 8" refX="5" refY="3" markerWidth="2.6" markerHeight="2.6" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L6 3L0 6z"/></marker>';
  const line = el('line', { class: 'passline', 'marker-end': 'url(#tip)' }, svg),
    ends = [
      [84, 24],
      [106, 34],
    ];
  const handles = ends.map((p, i) => {
    const g = el(
      'g',
      {
        class: `end${i ? ' to' : ''}`,
        tabindex: 0,
        role: 'slider',
        'aria-label': i ? 'Where the pass goes' : 'Where the pass starts',
        'aria-valuemin': 0,
        'aria-valuemax': 100,
      },
      svg,
    );
    el('circle', { r: 5, class: 'hit' }, g);
    el('circle', { r: i ? 1.7 : 2.1, class: 'dot' }, g);
    g.addEventListener('pointerdown', (e) => {
      g.setPointerCapture(e.pointerId);
      e.preventDefault();
      g.focus({ preventScroll: true });
    });
    g.addEventListener('pointermove', (e) => {
      if (!g.hasPointerCapture(e.pointerId)) return;
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      put(i, q.x, q.y);
    });
    g.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
      if (!by) return;
      e.preventDefault();
      put(i, ends[i][0] + by[0], ends[i][1] + by[1]);
    });
    return g;
  });
  function put(i, x, y) {
    ends[i] = [Math.min(119, Math.max(1, x)), Math.min(79, Math.max(1, y))];
    draw();
  }
  function draw() {
    const [a, b] = ends,
      before = danger.at(...a),
      after = danger.at(...b),
      gain = (after - before) * 100,
      long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      lost = (before + danger.at(120 - b[0], 80 - b[1])) * 100;
    handles.forEach((g, i) => {
      g.setAttribute('transform', `translate(${ends[i].map((n) => n.toFixed(2)).join(' ')})`);
      g.setAttribute('aria-valuenow', (100 * (i ? after : before)).toFixed(1));
      g.setAttribute('aria-valuetext', `${chance(i ? after : before)} attacks from here end in a goal`);
    });
    for (const [k, v] of Object.entries({
      x1: a[0],
      y1: a[1],
      x2: b[0] - ((b[0] - a[0]) / long) * 2,
      y2: b[1] - ((b[1] - a[1]) / long) * 2,
    }))
      line.setAttribute(k, v.toFixed(2));
    $('before').textContent = chance(before);
    $('after').textContent = chance(after);
    const size = Math.abs(gain) < 0.95 ? Math.abs(gain).toFixed(1) : String(Math.round(Math.abs(gain)));
    $('worth').textContent =
      Math.abs(gain) < 0.15
        ? `This pass changes almost nothing. Lost, it would cost about ${lost.toFixed(1)} goals in every 100.`
        : `Try this pass 100 times and you score about ${size} ${size === '1' ? 'goal' : 'goals'} ${gain > 0 ? 'more' : 'fewer'}. Lost each time, it would cost about ${lost.toFixed(lost < 10 ? 1 : 0)}.`;
  }
  $('examples').append(
    ...EXAMPLES.map(([name, a, b]) =>
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            ends[0] = [...a];
            ends[1] = [...b];
            draw();
          },
        },
        name,
      ),
    ),
  );
  draw();
}
