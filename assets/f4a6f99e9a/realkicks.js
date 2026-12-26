// Real kicks from tracked games, next to what the Physics Lab's three forces say about the same launch.
import { $, getJSON, param, setParams } from './site.js';
import { esc, joined } from './views.js';
import { TURN, axisOf, forces, kmh, spinFor, step } from './physics.js';
import { along, createView, room } from './labview.js';
import { cloud, dragCloud, INK, rule, text } from './cloud.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  size = (v) => Math.hypot(...v),
  data = await getJSON('data/physics/kicks.json').catch(() => null);
if (!data) {
  const { sorry } = await import('./site.js');
  sorry($('kickpanel'));
  throw new Error('kicks');
}
let kick,
  model,
  plain,
  t = 0,
  playing = false,
  last = 0;
const GRAVITY = { drag: false, magnus: false };
/** Flies a launch until the ball is back on the grass. Every row is [t, x, y, z, vx, vy, vz]. */
function flight(q, air, w, on) {
  let p = q.slice(0, 3),
    v = q.slice(3, 6),
    t = 0;
  const path = [[0, ...p, ...v]];
  while (t < 9 && p[2] > 0.11 - 1e-6) {
    [p, v] = step(p, v, w, 0.01, air, on);
    t += 0.01;
    path.push([t, ...p, ...v]);
  }
  return path;
}
const mix = (path, hz, time) => {
  const f = Math.max(0, Math.min(path.length - 1, time * hz)),
    a = Math.floor(f),
    b = Math.min(path.length - 1, a + 1);
  return path[a].map((c, i) => c + (f - a) * (path[b][i] - c));
};
const end = () => (kick.path.length - 1) / kick.hz,
  spinWords = (q) => {
    const [up, side] = [q[6], q[7]],
      w = spinFor(Math.hypot(up, side), kick.rho),
      n = w === null ? null : w / TURN,
      kind = [
        Math.abs(up) > 0.06 && (up > 0 ? 'backspin' : 'topspin'),
        Math.abs(side) > 0.06 && `spin to the ${side > 0 ? 'left' : 'right'}`,
      ].filter(Boolean);
    if (n !== null && n < 0.75) return ['Almost none', 'The air pushed it sideways or up by next to nothing.'];
    if (Math.abs(side) > Math.abs(up)) kind.reverse();
    return [
      n === null || n > 10 ? 'More than 10 turns a second' : `About ${Math.round(n)} turns a second`,
      `${kind.join(' and ')[0].toUpperCase()}${kind.join(' and ').slice(1)}, worked out from how hard the air pushed.`,
    ];
  };
const scene = () => {
  const now = mix(model, 100, t),
    seen = mix(kick.path, kick.hz, t);
  return {
    seen: kick.path,
    shown: Math.floor(t * kick.hz),
    model,
    plain,
    now: seen,
    forces: forces(now.slice(4), axis(), air()),
    turn: t * 20,
  };
};
const air = () => ({ g: 9.8, rho: kick.rho, cd: kick.q[8], cl: Math.hypot(kick.q[6], kick.q[7]) }),
  axis = () => axisOf(kick.q);
const views = [
  ['high', 'side'],
  ['wide', 'above'],
].map(([id, kind]) => createView($(id), (ctx, w, h) => kick && along(ctx, w, h, scene(), kind)));

function open(i) {
  kick = data.shown[i];
  const g = data.games[kick.game],
    q = kick.q;
  model = flight(q, air(), axis());
  plain = flight(q, air(), axis(), GRAVITY);
  t = 0;
  $('when').max = end().toFixed(2);
  for (const b of $('kickList').querySelectorAll('button')) {
    const on = Number(b.dataset.i) === i;
    b.setAttribute('aria-pressed', String(on));
    if (on) {
      const list = $('kickList'),
        a = b.getBoundingClientRect(),
        c = list.getBoundingClientRect();
      list.scrollLeft += a.left - c.left - (c.width - a.width) / 2;
    }
  }
  const speed = size(q.slice(3, 6)),
    up = (Math.atan2(q[5], Math.hypot(q[3], q[4])) * 180) / Math.PI,
    far = (p) => p.at(-1)[2],
    [spin, spinLine] = spinWords(q);
  $('kickTitle').textContent = `${kick.why}: ${kick.name}`;
  $('kickMeta').innerHTML = joined(
    `${esc(kick.what[0].toUpperCase() + kick.what.slice(1))}, ${kick.minute} of ${esc(g.home)} ${g.score[0]}–${g.score[1]} ${esc(g.away)}. <a href="/replay/?game=${g.id}&amp;t=${Math.max(0, Math.round(kick.t - 3))}">Watch it in the replay</a>`,
  );
  $('kickFacts').innerHTML = [
    ['Off the foot', `${kmh(speed)}\u00a0km/h`, `${Math.round(up)}° above the grass.`],
    ['Spin', spin, spinLine],
    ['The lab’s miss', `${Math.round(kick.miss)}\u00a0cm`, 'How far the solid line usually is from the dots.'],
    ['With no air', `${Math.round(far(plain))}\u00a0m`, `Instead of ${Math.round(far(model))}\u00a0m before it lands.`],
  ]
    .map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}</dd><dd class="why">${c}</dd></div>`)
    .join('');
  setParams({ kick: i || null });
  shape();
  draw();
  if (!calm) play();
  else {
    t = end() / 2;
    draw();
  }
}
/** The two pictures are as tall as the kick needs. */
function shape() {
  const { high, wide } = room({ seen: kick.path, model }, $('high').clientWidth);
  $('high').style.height = `${high}px`;
  $('wide').style.height = `${wide}px`;
}
addEventListener('resize', shape);
function draw() {
  $('when').value = t;
  $('whenText').textContent = `${t.toFixed(2)} s`;
  $('play').textContent = playing ? 'Pause' : 'Play';
  views.forEach((v) => v.draw());
}
function tick(ms) {
  if (!playing) return;
  t = Math.min(end(), t + Math.min(0.1, (ms - last) / 1000));
  last = ms;
  if (t >= end()) playing = false;
  draw();
  if (playing) requestAnimationFrame(tick);
}
function play() {
  if (t >= end()) t = 0;
  playing = true;
  last = performance.now();
  requestAnimationFrame(tick);
  draw();
}
$('play').onclick = () => {
  if (playing) {
    playing = false;
    draw();
  } else play();
};
$('when').oninput = () => {
  playing = false;
  t = Number($('when').value);
  draw();
};
$('kickList').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) open(Number(b.dataset.i));
};
const asked = Number(param('kick'));
open(Number.isInteger(asked) && data.shown[asked] ? asked : 0);

/* ---------- All the kicks together ---------- */
cloud(
  'gravityDots',
  'gravityTip',
  data.all,
  (ctx, w, h) => {
    const lo = 7,
      hi = 13,
      X = (g) => 16 + ((Math.max(lo, Math.min(hi, g)) - lo) / (hi - lo)) * (w - 32),
      base = h - 40,
      bins = new Map(),
      wide = 0.2,
      dots = [];
    data.all
      .map((a, k) => [a[2], k])
      .sort((a, b) => a[0] - b[0])
      .forEach(([g, k]) => {
        const b = Math.floor((Math.max(lo, Math.min(hi - 0.01, g)) - lo) / wide),
          n = bins.get(b) ?? 0;
        bins.set(b, n + 1);
        dots.push({ b, n, k });
      });
    const most = Math.max(...bins.values()),
      up = Math.min(9, (base - 34) / most),
      mid = data.sum.g[1];
    rule(ctx, 16, base + 5, w - 16, base + 5, '#4a5d70');
    for (let g = lo; g <= hi; g++)
      text(
        ctx,
        g === lo ? `${g} or less` : g === hi ? `${g} or more` : g,
        X(g),
        base + 22,
        g === lo ? 'left' : g === hi ? 'right' : 'center',
      );
    text(ctx, 'Gravity each kick points to, m/s²', w / 2, h - 3);
    rule(ctx, X(mid), 22, X(mid), base + 5, INK, 1.5);
    ctx.font = '700 13px Archivo, Arial, sans-serif';
    text(ctx, `Middle: ${mid}`, X(mid), 15, 'center', INK);
    ctx.font = '500 12.5px Archivo, Arial, sans-serif';
    return dots.map(({ b, n, k }) => ({ k, x: X(lo + (b + 0.5) * wide), y: base - n * up }));
  },
  ([lift, cd, g]) => `This kick points to ${g.toFixed(2)}\u00a0m/s².`,
);
dragCloud('dragDots', 'dragTip', data);
