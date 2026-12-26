// The Physics Lab's front page: one kick at a time, half as fast as real life, with its forces.
import { $ } from './site.js';
import { TURN, during, fly, forces } from './physics.js';
import { behind, createView } from './labview.js';
import { KICKS } from './kicks.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  order = ['bend', 'dip', 'drive', 'moon'];
let n = 0,
  s,
  flight,
  ghost,
  t = 0,
  playing = false,
  last = 0;
const view = createView($('homeKick'), (ctx, w, h) => {
  const now = during(flight.path, t);
  behind(ctx, w, h, {
    kick: s,
    path: flight.path,
    ghost,
    now,
    shown: flight.path.findLastIndex((p) => p[0] <= t),
    forces: forces(now.slice(4), flight.w, flight.air),
    wall: flight.wall,
    turn: t * TURN * (s.spin || s.top),
    named: true,
  });
});
function set(i) {
  n = i;
  const { kick, name } = KICKS[order[n]];
  s = { ...kick, left: kick.aim + (Math.atan2(kick.side, kick.far) * 180) / Math.PI };
  flight = fly(s);
  ghost = s.place === 'moon' ? null : fly({ ...s, wall: false }, { on: { drag: false, magnus: false } }).path;
  $('homeName').textContent = `${name}, at half speed`;
  $('homeSet').href = `/physics-lab/free-kick/${n ? `?kick=${order[n]}` : ''}`;
  t = calm ? flight.time * 0.6 : 0;
}
function tick(ms) {
  if (!playing) return;
  t = Math.min(flight.time, t + Math.min(0.1, (ms - last) / 1000) / 2);
  last = ms;
  if (t >= flight.time) playing = false;
  view.draw();
  if (playing) requestAnimationFrame(tick);
}
function play() {
  const on = playing;
  playing = true;
  last = performance.now();
  view.draw();
  if (!on) requestAnimationFrame(tick);
}
$('nextKick').onclick = () => {
  set((n + 1) % order.length);
  if (calm) view.draw();
  else play();
};
set(0);
if (calm) view.draw();
else play();
