// The code page of the Physics Lab: a small editor on one side, what the program draws on the other.
import { $ } from './site.js';
import { run } from './python.js';
import { PROGRAMS } from './programs.js';
import { during, judge, tell } from './physics.js';
import { behind, createView, fromSide } from './labview.js';
const box = $('code'),
  painted = $('painted'),
  nums = $('nums'),
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  GOAL = 23,
  INK = ['#4fd39a', '#7db0ea', '#f0a35e'],
  esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
let which = 'kick',
  flight = null,
  ghost = null,
  lines = [],
  t = 0,
  playing = false,
  last = 0,
  wrong = 0,
  before = null;

/* ---------- The editor ---------- */
const TOKENS =
  /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b(and|or|not|if|elif|else|while|for|in|def|return|break|continue|pass|from|import|global|True|False|None|is)\b|((?<![\p{L}_\d])\d[\d.]*(?:e[+-]?\d+)?)/giu;
function color() {
  const text = box.value,
    rows = text.split('\n');
  painted.innerHTML = `${text
    .replace(
      TOKENS,
      (m, note, string, word, number) => `\u0001${note ? 'n' : string ? 's' : word ? 'w' : 'd'}${m}\u0002`,
    )
    .replace(/[&<>]/g, (c) => esc(c))
    .replace(/\u0001(.)/g, '<i class="$1">')
    .replaceAll('\u0002', '</i>')}\n`;
  nums.innerHTML = rows.map((_, i) => `<span${i + 1 === wrong ? ' class="wrong"' : ''}>${i + 1}</span>`).join('');
  box.rows = Math.max(12, rows.length);
}
const keyOf = (k) => `code:${k}`,
  saved = (k) => {
    try {
      return localStorage.getItem(keyOf(k));
    } catch {
      return null;
    }
  },
  save = () => {
    try {
      if (box.value === PROGRAMS[which].code) localStorage.removeItem(keyOf(which));
      else localStorage.setItem(keyOf(which), box.value);
    } catch {
      /* private windows may not keep it */
    }
  };
/** Types text at the cursor in a way the browser's undo understands. */
const type = (text) => {
  if (!document.execCommand?.('insertText', false, text)) {
    box.setRangeText(text, box.selectionStart, box.selectionEnd, 'end');
    box.dispatchEvent(new Event('input'));
  }
};
let free = false; // after Escape, Tab leaves the editor as it does everywhere else
box.oninput = () => {
  wrong = 0;
  before = null;
  color();
  save();
  reset();
};
box.onscroll = () => {
  painted.scrollLeft = box.scrollLeft;
};
box.onblur = () => {
  free = false;
};
box.onkeydown = (e) => {
  if (e.key === 'Escape') {
    free = true;
    return;
  }
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault();
    go();
    return;
  }
  if (e.isComposing) return;
  if (e.key === 'Tab' && !free && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    const { value: s, selectionStart: a, selectionEnd: b } = box,
      from = s.lastIndexOf('\n', a - 1) + 1,
      many = s.slice(a, b).includes('\n');
    if (!many && !e.shiftKey) {
      type(' '.repeat(4 - ((a - from) % 4)));
      return;
    }
    const end = s.indexOf('\n', b - (many && s[b - 1] === '\n' ? 1 : 0)),
      to = end < 0 ? s.length : end,
      old = s.slice(from, to),
      next = old.replace(/^( {1,4})?/gm, (x) => (e.shiftKey ? '' : `    ${x}`));
    box.setSelectionRange(from, to);
    type(next);
    if (many) box.setSelectionRange(from, from + next.length);
    else {
      const at = Math.max(from, a + next.length - old.length);
      box.setSelectionRange(at, at);
    }
    return;
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
    const s = box.value.slice(0, box.selectionStart),
      row = s.slice(s.lastIndexOf('\n') + 1);
    e.preventDefault();
    type(`\n${/^ */.exec(row)[0]}${/:\s*(#.*)?$/.test(row) ? '    ' : ''}`);
  }
};
const reset = () => {
  const own = box.value === PROGRAMS[which].code;
  $('reset').hidden = own && before === null;
  $('reset').textContent = own ? 'Get my version back' : 'Back to the original';
};
$('reset').onclick = () => {
  const own = box.value;
  if (before !== null) {
    box.value = before;
    before = null;
  } else {
    before = own;
    box.value = PROGRAMS[which].code;
  }
  wrong = 0;
  color();
  save();
  reset();
  go();
};

/* ---------- Running it ---------- */
/** Runs a program and collects what it drew. */
function result(code) {
  const kick = [],
    drawn = new Map(),
    r = run(code, {
      ball: [
        3,
        4,
        (x, y, z, time) => {
          if (kick.length < 2e4) kick.push([time, x, y - GOAL, z]);
        },
      ],
      plot: [
        2,
        3,
        (a, b, name = '') => {
          if (!drawn.has(name) && drawn.size < 3) drawn.set(name, []);
          const l = drawn.get(name);
          if (l && l.length < 2e4) l.push([a, b]);
        },
        2,
      ],
    });
  const timed = kick.length > 1 && kick.every((p, i) => p[0] !== undefined && (!i || p[0] > kick[i - 1][0]));
  if (!timed)
    kick.forEach((p, i) => {
      p[0] = (1.2 * i) / Math.max(1, kick.length - 1);
    });
  return { ...r, timed, path: kick.length > 1 ? kick : null, lines: [...drawn].filter(([, l]) => l.length) };
}
/* When a program stops at a mistake before drawing anything, the last picture stays, faded. */
let drawnFor = null;
function go() {
  const r = result(box.value),
    own = box.value !== PROGRAMS[which].code,
    old = Boolean(r.error && !r.path && !r.lines.length && drawnFor === which && (flight || lines.length));
  wrong = r.error?.line ?? 0;
  color();
  $('stale').hidden = !old;
  $('picture').classList.toggle('old', old);
  if (old) {
    $('trouble').hidden = false;
    $('trouble').innerHTML = `<b>Line ${r.error.line}.</b> ${esc(r.error.message)}`;
    $('printed').textContent = r.printed.join('\n');
    $('printed').hidden = !r.printed.length;
    $('trouble').scrollIntoView({ block: 'nearest' });
    return;
  }
  drawnFor = which;
  flight = r.path;
  lines = r.lines;
  ghost = own && flight ? result(PROGRAMS[which].code).path : null;
  $('ghostKey').hidden = !ghost;
  $('trouble').hidden = !r.error;
  if (r.error) $('trouble').innerHTML = `<b>Line ${r.error.line}.</b> ${esc(r.error.message)}`;
  $('printed').textContent = r.printed.join('\n');
  $('printed').hidden = !r.printed.length;
  $('flown').hidden = !flight;
  $('drawn').hidden = !lines.length;
  $('nothing').hidden = Boolean(flight || lines.length || r.error);
  const end = flight && judge(flight);
  $('verdict').hidden = !flight;
  if (flight) {
    const [word, line] = end ? tell(end) : ['', 'The program ends while the ball is still in the air.'];
    $('verdict').innerHTML =
      `${word ? `<b>${word}.</b> ` : ''}${r.timed || !end ? line : 'Give ball() the time as a fourth number to see how long it took.'}`;
  }
  if (flight) {
    t = 0;
    $('when').max = flight.at(-1)[0].toFixed(3);
    if (calm) {
      t = flight.at(-1)[0];
      draw();
    } else play();
  }
  chart.draw();
  if (r.error) $('trouble').scrollIntoView({ block: 'nearest' });
  else if (innerWidth < 1000) $('picture').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
}
const scene = () => ({
    kick: { far: Math.max(6, -flight[0][2]), side: flight[0][1] },
    path: flight,
    ghost,
    now: during(flight, t),
    shown: flight.findLastIndex((p) => p[0] <= t),
    turn: t * 12,
  }),
  views = [
    ['behind', behind],
    ['side', fromSide],
  ].map(([id, paint]) => createView($(id), (ctx, w, h) => flight && paint(ctx, w, h, scene())));
function draw() {
  $('when').value = t;
  $('whenText').textContent = `${t.toFixed(2)} s`;
  $('play').textContent = playing ? 'Pause' : 'Play';
  views.forEach((v) => v.draw());
}
function tick(ms) {
  if (!playing || !flight) return;
  const end = flight.at(-1)[0];
  t = Math.min(end, t + Math.min(0.1, (ms - last) / 1000));
  last = ms;
  if (t >= end) playing = false;
  draw();
  if (playing) requestAnimationFrame(tick);
}
function play() {
  if (t >= flight.at(-1)[0]) t = 0;
  const on = playing;
  playing = true;
  last = performance.now();
  if (!on) requestAnimationFrame(tick);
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

/* ---------- The graph ---------- */
const nice = (span, about) => {
    const raw = span / about,
      k = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].map((m) => m * k).find((s) => s >= raw) ?? raw;
  },
  say = (v, step) =>
    v.toFixed(
      Math.max(
        0,
        Math.min(
          6,
          -Math.floor(Math.log10(step) + 1e-9) +
            (/^2\.5/.test(String(step / 10 ** Math.floor(Math.log10(step)))) ? 1 : 0),
        ),
      ),
    );
let hover = null,
  spot = null;
const chart = createView($('graph'), (ctx, w, h) => {
  if (!lines.length) return;
  const all = lines.flatMap(([, l]) => l),
    xs = all.map((p) => p[0]),
    ys = all.map((p) => p[1]),
    low = (l) => l.reduce((a, b) => Math.min(a, b)),
    top = (l) => l.reduce((a, b) => Math.max(a, b));
  let [x0, x1, y0, y1] = [low(xs), top(xs), Math.min(0, low(ys)), Math.max(0, top(ys))];
  if (x0 === x1) x1 = x0 + 1;
  if (y0 === y1) y1 = y0 + 1;
  const sy = nice(y1 - y0, 5),
    sx = nice(x1 - x0, w < 420 ? 4 : 6);
  y0 = Math.floor(y0 / sy + 1e-9) * sy;
  y1 = Math.ceil(y1 / sy - 1e-9) * sy;
  ctx.font = '500 12.5px Archivo, Arial, sans-serif';
  const L = Math.max(...[y0, y1].map((v) => ctx.measureText(say(v, sy)).width)) + 16,
    T = 26,
    B = 28,
    X = (v) => L + ((v - x0) / (x1 - x0)) * (w - L - 14),
    Y = (v) => h - B - ((v - y0) / (y1 - y0)) * (h - T - B);
  ctx.fillStyle = '#a3b3c2';
  ctx.textAlign = 'right';
  for (let v = y0; v <= y1 + sy / 2; v += sy) {
    ctx.strokeStyle = Math.abs(v) < sy / 1e6 ? '#4a5d70' : '#2a3848';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(L, Y(v));
    ctx.lineTo(w - 14, Y(v));
    ctx.stroke();
    ctx.fillText(say(v, sy), L - 8, Y(v) + 4);
  }
  ctx.textAlign = 'center';
  for (let v = Math.ceil(x0 / sx - 1e-9) * sx; v <= x1 + sx / 1e6; v += sx) ctx.fillText(say(v, sx), X(v), h - B + 18);
  ctx.textAlign = 'left';
  let left = 14;
  lines.forEach(([name, l], i) => {
    ctx.strokeStyle = INK[i];
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    l.forEach((p, k) => (k ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1]))));
    ctx.stroke();
    if (!name) return;
    if (lines.length > 1) {
      ctx.beginPath();
      ctx.moveTo(left, 9);
      ctx.lineTo(left + 14, 9);
      ctx.stroke();
      left += 20;
    }
    ctx.fillStyle = '#edf2f7';
    ctx.fillText(name, left, 13);
    left += ctx.measureText(name).width + 18;
  });
  spot = null;
  if (hover !== null) {
    lines.forEach(([name, l], i) => {
      const p = l.reduce((a, b) => (Math.abs(X(b[0]) - hover) < Math.abs(X(a[0]) - hover) ? b : a));
      if (!spot) {
        spot = [p[0]];
        ctx.strokeStyle = '#edf2f766';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(p[0]), T);
        ctx.lineTo(X(p[0]), h - B);
        ctx.stroke();
      }
      spot.push([name, p[1]]);
      ctx.beginPath();
      ctx.arc(X(p[0]), Y(p[1]), 5, 0, 7);
      ctx.fillStyle = INK[i];
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }
  $('graphNow').textContent = spot
    ? `At ${spot[0].toFixed(2)}: ${spot
        .slice(1)
        .map(([n, v]) => `${n ? `${n} ` : ''}${v.toFixed(2)}`)
        .join(', ')}`
    : 'Point at the graph to read it.';
});
$('graph').onpointermove = $('graph').onpointerdown = (e) => {
  hover = e.offsetX;
  chart.draw();
};
$('graph').onpointerleave = () => {
  hover = null;
  chart.draw();
};

/* ---------- Choosing a program ---------- */
function open(k) {
  which = k;
  box.value = saved(k) ?? PROGRAMS[k].code;
  before = null;
  wrong = 0;
  $('tryThis').textContent = PROGRAMS[k].try;
  color();
  reset();
  go();
}
for (const r of document.querySelectorAll('[name=program]')) r.onchange = () => open(r.value);
$('run').onclick = go;
if (/Mac|iPhone|iPad/.test(navigator.platform)) $('keys').textContent = '⌘ Enter';
{
  const first = document.querySelector('[name=program][value=kick]');
  first.checked = true;
}
const keepPlace = scrollY;
open('kick');
scrollTo(0, keepPlace);
