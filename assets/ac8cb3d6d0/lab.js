// The free kick page of the Physics Lab: sets a kick, flies it and shows the three forces on the ball.
import { $, copyLink, param } from './site.js';
import { BALL, G, TURN, during, fly, forces, kmh, tell } from './physics.js';
import { behind, createView, fromAbove, fromSide } from './labview.js';
import { DIALS, KICKS, saySetting } from './kicks.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  state = { ...KICKS.bend.kick },
  on = { gravity: true, drag: true, magnus: true },
  size = (v) => Math.hypot(...v);
let flight,
  ghost,
  t = 0,
  playing = false,
  last = 0,
  preset = 'bend';

/** The kick as the physics wants it: the aim is measured from the middle of the goal. */
const kick = () => ({ ...state, left: state.aim + (Math.atan2(state.side, state.far) * 180) / Math.PI });
const scene = () => {
  const now = during(flight.path, t),
    shown = flight.path.findLastIndex((p) => p[0] <= t),
    list = forces(now.slice(4), flight.w, flight.air, on);
  return {
    kick: state,
    path: flight.path,
    ghost: ghost?.path,
    now,
    shown,
    forces: list,
    wall: flight.wall,
    turn: t * TURN * (state.spin || state.top),
    named: true,
  };
};
const views = [
  ['behind', behind],
  ['above', fromAbove],
  ['beside', fromSide],
].map(([id, paint]) => createView($(id), (ctx, w, h) => flight && paint(ctx, w, h, scene())));

function solve() {
  const k = kick();
  flight = fly(k, { on });
  const plain = k.place === 'moon' || (!on.drag && !on.magnus);
  ghost = plain ? null : fly({ ...k, wall: false }, { on: { gravity: on.gravity, drag: false, magnus: false } });
  $('ghostKey').hidden = plain;
  $('when').max = flight.time.toFixed(3);
  if (t > flight.time) t = flight.time;
  const [word, line] = tell(flight);
  $('verdict').innerHTML = `<b>${word}.</b> ${line}`;
  $('verdict').dataset.end = flight.end;
  const slow = Math.min(...flight.path.map((p) => size(p.slice(4)))),
    { air } = flight;
  $('caution').hidden = !(air.rho && on.drag && slow < 9.5);
  draw();
}
function draw() {
  const now = during(flight.path, t),
    v = now.slice(4),
    f = forces(v, flight.w, flight.air, on),
    sum = [0, 1, 2].map((i) => f.gravity[i] + f.drag[i] + f.magnus[i]),
    total = size(sum),
    a = total / BALL.m;
  for (const k of ['gravity', 'drag', 'magnus']) {
    $(`${k}Now`).textContent = `${size(f[k]).toFixed(1)}\u00a0N`;
    $(`${k}Bar`).style.width = `${Math.min(100, (size(f[k]) / 8) * 100).toFixed(1)}%`;
  }
  $('sumNow').textContent = `${total.toFixed(1)}\u00a0N`;
  $('accNow').textContent = `${a.toFixed(1)}\u00a0m/s²`;
  $('gNow').textContent = `${(a / G).toFixed(1)} times g`;
  $('speedNow').textContent = `${kmh(size(v))}\u00a0km/h`;
  $('when').value = t;
  $('whenText').textContent = `${t.toFixed(2)} s`;
  $('kick').textContent = playing ? 'Pause' : t > 0 && t < flight.time ? 'Go on' : 'Kick';
  views.forEach((x) => x.draw());
}
function tick(ms) {
  if (!playing) return;
  t = Math.min(
    flight.time,
    t + Math.min(0.1, (ms - last) / 1000) * Number(document.querySelector('[name=pace]:checked').value),
  );
  last = ms;
  if (t >= flight.time) playing = false;
  draw();
  if (playing) requestAnimationFrame(tick);
}
function play() {
  if (t >= flight.time) t = 0;
  playing = true;
  last = performance.now();
  requestAnimationFrame(tick);
  draw();
}

/** Puts the settings on the sliders. */
function show() {
  for (const id in DIALS) {
    $(id).value = state[id];
    const text = saySetting(id, state);
    $(`${id}Text`).textContent = text;
    $(id).setAttribute('aria-valuetext', text);
  }
  $('place').value = state.place;
  $('wall').checked = state.wall;
  for (const r of document.querySelectorAll('[name=try]')) r.checked = r.value === preset;
  $('tryNote').textContent = preset ? KICKS[preset].note : 'Your own kick.';
  $('spinOff').hidden = state.place !== 'moon';
}
const changed = () => {
  preset = null;
  playing = false;
  show();
  solve();
};
for (const id in DIALS)
  $(id).oninput = () => {
    state[id] = Number($(id).value);
    changed();
  };
$('place').onchange = () => {
  state.place = $('place').value;
  changed();
};
$('wall').onchange = () => {
  state.wall = $('wall').checked;
  changed();
};
for (const r of document.querySelectorAll('[name=try]'))
  r.onchange = () => {
    preset = r.value;
    Object.assign(state, KICKS[preset].kick);
    for (const k in on) {
      on[k] = true;
      $(`${k}On`).checked = true;
    }
    show();
    t = 0;
    solve();
    if (!calm) play();
  };
for (const k in on)
  $(`${k}On`).onchange = () => {
    on[k] = $(`${k}On`).checked;
    solve();
  };
$('when').oninput = () => {
  playing = false;
  t = Number($('when').value);
  draw();
};
$('kick').onclick = () => {
  if (playing) {
    playing = false;
    draw();
  } else play();
};
$('share').onclick = () =>
  copyLink($('share'), {
    v: state.speed,
    up: state.up,
    aim: state.aim,
    spin: state.spin,
    top: state.top,
    far: state.far,
    side: state.side,
    at: state.place,
    wall: Number(state.wall),
  });

// A shared link carries its own settings. Anything odd in it is ignored.
if (param('v')) {
  const names = { speed: 'v' };
  for (const id in DIALS) {
    const v = Number(param(names[id] ?? id)),
      [, , lo, hi] = DIALS[id];
    if (param(names[id] ?? id) !== null && v >= lo && v <= hi) state[id] = v;
  }
  if (['sea', 'mexico', 'lapaz', 'moon'].includes(param('at'))) state.place = param('at');
  state.wall = param('wall') !== '0';
  preset = null;
} else if (KICKS[param('kick')]) {
  preset = param('kick');
  Object.assign(state, KICKS[preset].kick);
}
show();
solve();
if (calm) {
  t = flight.time * 0.55;
  draw();
} else play();
