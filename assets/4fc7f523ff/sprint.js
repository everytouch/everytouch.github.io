// Real sprints: the runner on a strip of grass, and the speed curve whose slope is the acceleration and whose area is the distance.
import { $, getJSON, param, setParams, sorry } from './site.js';
import { esc, joined } from './views.js';
import { G, accelAt, fallFrom, speedAt } from './physics.js';
import { createView, words } from './labview.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  data = await getJSON('data/physics/sprints.json').catch(() => {
    sorry($('sprintpanel'));
    throw new Error('sprints');
  });
const INK = ['#0b6b45', '#1f6fd1'],
  SPOT = ['#ffd83d', '#ffffff'],
  n1 = (v) => v.toFixed(1);
let run = [data.shown[0]],
  t = 0,
  playing = false,
  last = 0;

/** A runner's measured speed or distance at a time. Time 0 is the moment they pass 6 km/h. */
const read = (r, key, time) => {
  const f = Math.max(0, Math.min(r[key].length - 1, r.lead + time * data.hz)),
    a = Math.floor(f),
    b = Math.min(r[key].length - 1, a + 1);
  return r[key][a] + (f - a) * (r[key][b] - r[key][a]);
};
const law = (r, time) => speedAt(time - r.t0, r.vmax, r.tau),
  push = (r, time) => accelAt(time - r.t0, r.vmax, r.tau),
  end = () => Math.max(...run.map((r) => r.time)),
  short = (name) => name.split(' ').slice(-1)[0];
/** When a runner has covered this many meters, or null if the sprint was shorter. */
const reaches = (r, m) => {
  for (let k = 0.02; k <= r.time; k += 0.02) if (read(r, 'd', k) >= m) return k;
  return null;
};

const strip = createView($('strip'), (ctx, w, h) => {
  const far = Math.max(...run.map((r) => r.far)) + 5,
    X = (m) => 34 + (m / far) * (w - 60),
    lane = h / run.length;
  ctx.fillStyle = '#27603f';
  ctx.fillRect(0, 0, w, h);
  for (let m = 0; m < far; m += 10) {
    ctx.fillStyle = '#ffffff4d';
    ctx.fillRect(X(m) - 1, 0, 2, h);
    words(ctx, m ? `${m}\u00a0m` : 'Start', X(m) + 6, 15, 'left', true);
  }
  run.forEach((r, i) => {
    const y = lane * i + lane / 2 + 7,
      now = Math.min(t, r.time),
      x = X(read(r, 'd', now)),
      a = t > r.time ? 0 : push(r, now);
    if (i) {
      ctx.fillStyle = '#ffffff33';
      ctx.fillRect(0, lane * i, w, 1);
    }
    ctx.strokeStyle = '#ffffff8c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(X(0), y);
    ctx.lineTo(x, y);
    ctx.stroke();
    if (a > 0.15) {
      const to = x + 15 + a * 9;
      ctx.strokeStyle = '#0b2419';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(to - 6, y);
      ctx.stroke();
      ctx.strokeStyle = ctx.fillStyle = '#ffa27f';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(to - 6, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(to, y);
      ctx.lineTo(to - 10, y - 5.5);
      ctx.lineTo(to - 10, y + 5.5);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, 7);
    ctx.fillStyle = '#0b2419';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 11.5, 0, 7);
    ctx.fillStyle = SPOT[i];
    ctx.fill();
    ctx.fillStyle = '#13211b';
    ctx.font = '750 11px Archivo, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      r.name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join(''),
      x,
      y + 4,
    );
    ctx.textAlign = 'left';
    words(ctx, short(r.name), Math.min(x, w - 90) + (x > w * 0.75 ? -110 : 0) - 10, y - 18);
  });
});
const chart = createView($('curve'), (ctx, w, h) => {
  const L = 40,
    R = 14,
    T = 26,
    B = 34,
    long = Math.max(5, Math.ceil(end())),
    top = 11,
    X = (s) => L + (s / long) * (w - L - R),
    Y = (v) => h - B - (v / top) * (h - T - B),
    font = (weight = 500, size = 12.5) => {
      ctx.font = `${weight} ${size}px Archivo, Arial, sans-serif`;
    };
  font();
  ctx.fillStyle = '#56645d';
  ctx.textAlign = 'right';
  for (let v = 0; v <= 10; v += 2) {
    ctx.strokeStyle = v ? '#dfe5e1' : '#aeb9b2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L, Y(v));
    ctx.lineTo(w - R, Y(v));
    ctx.stroke();
    ctx.fillText(v, L - 8, Y(v) + 4);
  }
  ctx.textAlign = 'center';
  for (let s = 0; s <= long; s++) ctx.fillText(s === long ? `${s} s` : s, X(s), h - B + 18);
  ctx.textAlign = 'left';
  ctx.fillText('Speed, m/s', 2, 13);
  run.forEach((r, i) => {
    const now = Math.min(t, r.time),
      line = (from, to, f) => {
        ctx.beginPath();
        for (let k = 0; k <= 60; k++) {
          const s = from + ((to - from) * k) / 60;
          k ? ctx.lineTo(X(s), Y(f(s))) : ctx.moveTo(X(s), Y(f(s)));
        }
      };
    if (!i && now > 0) {
      line(0, now, (s) => law(r, s));
      ctx.lineTo(X(now), Y(0));
      ctx.lineTo(X(0), Y(0));
      ctx.closePath();
      ctx.fillStyle = '#0b6b4524';
      ctx.fill();
    }
    ctx.fillStyle = INK[i];
    ctx.globalAlpha = 0.45;
    for (let k = 0; k < r.v.length; k++) {
      const s = (k - r.lead) / data.hz;
      if (s < -0.01 || s > r.time + 0.05) continue;
      ctx.beginPath();
      ctx.arc(X(s), Y(r.v[k]), 2.6, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = INK[i];
    ctx.lineWidth = 2.4;
    line(0, r.time, (s) => law(r, s));
    ctx.stroke();
    if (!i) {
      const v = law(r, now),
        a = push(r, now),
        half = 0.75;
      ctx.strokeStyle = '#13211b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const from = Math.max(-now, -half, -v / Math.max(a, 1e-9)),
        to = Math.min(half, long - now, (top - v) / Math.max(a, 1e-9));
      ctx.moveTo(X(now + from), Y(v + a * from));
      ctx.lineTo(X(now + to), Y(v + a * to));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(X(now), Y(law(r, now)), 5.5, 0, 7);
    ctx.fillStyle = INK[i];
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (run.length > 1) {
      font(700, 13);
      ctx.fillStyle = '#13211b';
      const x = X(r.time) - 6,
        y = Y(law(r, r.time)),
        above = law(r, r.time) >= law(run[1 - i], Math.min(r.time, run[1 - i].time));
      ctx.textAlign = 'right';
      ctx.fillText(short(r.name), x, above ? y - 12 : y + 24);
      ctx.textAlign = 'left';
      font();
    }
  });
});

function draw() {
  const r = run[0],
    now = Math.min(t, r.time),
    v = law(r, now),
    a = push(r, now),
    d = read(r, 'd', now),
    m = Number($('mass').value),
    joules = (m * v * v) / 2,
    name = (n) => n.toLocaleString('en-US');
  $('when').value = t;
  $('whenText').textContent = `${t.toFixed(2)} s`;
  $('play').textContent = playing ? 'Pause' : 'Play';
  $('nSpeed').textContent = `${n1(v * 3.6)}\u00a0km/h`;
  $('sSpeed').textContent = `${n1(v)}\u00a0m/s, the height of the curve.`;
  $('nAccel').textContent = `${n1(a)}\u00a0m/s²`;
  $('nFar').textContent = `${n1(Math.max(0, d))}\u00a0m`;
  $('nPush').textContent = `${n1(a)} N/kg`;
  $('sPush').textContent = `Forward push for every kilogram: ${Math.round((a / G) * 100)}% of the runner’s own weight.`;
  $('massText').textContent = `${m}\u00a0kg`;
  $('massLine').innerHTML =
    `At that mass the push is <b>${name(Math.round((m * a) / 5) * 5)}\u00a0N</b> and the energy of motion is <b>${name(Math.round(joules / 50) * 50)} J</b>.`;
  $('fallLine').textContent =
    v > 1
      ? `Falling from ${n1(fallFrom(v))}\u00a0m would give the same speed, whatever the mass.`
      : 'The runner has almost no speed yet.';
  strip.draw();
  chart.draw();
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
function open() {
  const i = Number($('runner').value),
    j = $('rival').value;
  if (j === String(i)) $('rival').value = '';
  run = [data.shown[i], ...($('rival').value ? [data.shown[Number($('rival').value)]] : [])];
  for (const o of $('rival').options) o.disabled = o.value === String(i);
  const g = data.games[run[0].game];
  $('runTitle').textContent = `${run[0].name}, ${n1(run[0].top * 3.6)}\u00a0km/h`;
  $('runMeta').innerHTML = joined(
    `${run[0].minute} of ${esc(g.home)} ${g.score[0]}–${g.score[1]} ${esc(g.away)}. <a href="/replay/?game=${g.id}&amp;t=${Math.max(0, Math.round(run[0].t - 2))}">Watch it in the replay</a>`,
  );
  $('splits').innerHTML =
    `<thead><tr><th scope="col">Time to</th>${run.map((r) => `<th scope="col">${esc(short(r.name))}</th>`).join('')}</tr></thead><tbody>${[
      10, 20, 30, 40,
    ]
      .map((m) => [m, run.map((r) => reaches(r, m))])
      .filter(([, l]) => l.some((x) => x !== null))
      .map(
        ([m, l]) =>
          `<tr><th scope="row">${m}\u00a0m</th>${l.map((x) => `<td>${x === null ? '–' : `${x.toFixed(1)} s`}</td>`).join('')}</tr>`,
      )
      .join('')}</tbody>`;
  $('lawNumbers').innerHTML =
    `For this sprint the curve levels off at <b>${n1(run[0].vmax)}\u00a0m/s</b>, <i>τ</i> is <b>${n1(run[0].tau)} s</b>, and the line misses the measured speeds by ${n1(run[0].miss * 3.6)}\u00a0km/h.`;
  $('strip').style.height = `${run.length * 78}px`;
  $('when').max = end().toFixed(2);
  t = 0;
  setParams({ run: i || null, against: $('rival').value || null });
  if (calm) {
    t = end() / 3;
    draw();
  } else play();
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
$('mass').oninput = draw;
$('runner').onchange = $('rival').onchange = open;
const ok = (v) => v !== null && /^\d+$/.test(v) && data.shown[v];
if (ok(param('run'))) $('runner').value = param('run');
if (ok(param('against')) && param('against') !== $('runner').value) $('rival').value = param('against');
open();
