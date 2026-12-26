// University matches: the film with a box on every player and graphics on the grass. Click a box to follow that player.
import { $, h, param, setParams, getJSON, sorry } from './site.js';
import { createPitch, el } from './pitch.js';
import { heatGrid } from './engine.js';
import { createPaint } from './paint.js';
const film = $('film'),
  stage = $('stage'),
  boxes = $('boxes'),
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const RUN = 15,
  FAST = 20; // km/h
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`,
  metres = (m) => `${Math.round(m).toLocaleString('en-US')}\u00a0m`;
let d,
  people = [],
  chosen = null,
  wide = false,
  zoom = 1.35,
  shown = true,
  scale = 1,
  left = 0,
  top = 0,
  map,
  dots,
  heatKey = '',
  paint = null,
  picture = 'run',
  said = '';

/** Adds up a player's running, one keyframe at a time, so any moment can be looked up at once. */
function prepare(p, fps) {
  const n = p.v.length,
    far = new Float32Array(n),
    fast = new Float32Array(n),
    top = new Float32Array(n),
    bursts = new Uint16Array(n);
  let going = false;
  for (let i = 1; i < n; i++) {
    const v = p.v[i] / 10,
      kmh = v * 3.6;
    far[i] = far[i - 1] + v / fps;
    fast[i] = fast[i - 1] + (kmh >= RUN ? v / fps : 0);
    top[i] = Math.max(top[i - 1], kmh);
    const now = kmh >= FAST;
    bursts[i] = bursts[i - 1] + (now && !going ? 1 : 0);
    going = now;
  }
  const spots = Array.from({ length: Math.floor(n / fps) }, (_, s) => ({
    t: s,
    x: (p.pos[s * fps * 2] / 10) * (120 / 105),
    y: 80 - (p.pos[s * fps * 2 + 1] / 10) * (80 / 68),
  }));
  return { ...p, far, fast, top, bursts, spots, most: heatGrid(spots).max };
}
const between = (list, i, k, j) => {
  const a = list[i * j + k],
    b = list[Math.min(list.length / j - 1, i + 1) * j + k];
  return [a, b];
};
const at = (list, f, k, j) => {
  const i = Math.floor(f),
    [a, b] = between(list, i, k, j);
  return a + (b - a) * (f - i);
};

/** Where the picture looks: the middle of the players, moving smoothly, and never losing the chosen one. */
let path, rise;
function plan() {
  const n = d.players[0].v.length,
    r = d.fps * 2,
    field = d.players.filter((p) => !p.keeper);
  const middle = (k) =>
    Float32Array.from(
      { length: n },
      (_, i) =>
        field
          .map((p) => p.box[i * 4 + k] + p.box[i * 4 + 2 + k] / 2)
          .sort((a, b) => a - b)
          .slice(5, 15)
          .reduce((a, b) => a + b, 0) / 10,
    );
  const smooth = (raw) =>
    raw.map((_, i) => {
      let s = 0,
        w = 0;
      for (let j = Math.max(0, i - r); j <= Math.min(n - 1, i + r); j++) {
        const k = r + 1 - Math.abs(i - j);
        s += raw[j] * k;
        w += k;
      }
      return s / w;
    });
  path = smooth(middle(0));
  rise = smooth(middle(1));
}
function measure() {
  const r = stage.getBoundingClientRect();
  scale = wide ? r.width / d.size[0] : (r.height / d.size[1]) * zoom;
}

const time = () => film.currentTime,
  last = () => d.players[0].v.length - 1;
let from = 0;
function draw(t = time()) {
  if (!d) return;
  const f = Math.min(last(), t * d.fps),
    i = Math.floor(f),
    W = stage.clientWidth / scale,
    H = stage.clientHeight / scale,
    me = people.find((p) => p.id === chosen);
  const keep = (from, size, spot, edge) => Math.min(spot - edge, Math.max(spot + edge - size, from));
  let x = wide ? 0 : at(path, f, 0, 1) - W / 2,
    y = wide ? 0 : at(rise, f, 0, 1) - H * 0.45;
  if (me && !wide) {
    x = keep(x, W, at(me.box, f, 0, 4) + at(me.box, f, 2, 4) / 2, W * 0.2);
    y = keep(y, H, at(me.box, f, 1, 4) + at(me.box, f, 3, 4) / 2, H * 0.2);
  }
  left = Math.max(0, Math.min(d.size[0] - W, x));
  top = Math.max(0, Math.min(d.size[1] - H, y));
  from = i;
  film.style.transform = `translate(${(-left * scale).toFixed(1)}px,${(-top * scale).toFixed(1)}px) scale(${((d.size[0] * scale) / film.videoWidth || 0).toFixed(5)})`;
  for (const p of people) {
    const [bx, by, bw, bh] = [0, 1, 2, 3].map((k) => at(p.box, f, k, 4)),
      b = p.node,
      sx = (bx - left) * scale;
    b.style.visibility = sx > -40 && sx < stage.clientWidth + 10 ? '' : 'hidden';
    b.style.transform = `translate(${sx.toFixed(1)}px,${((by - top) * scale).toFixed(1)}px)`;
    b.style.width = `${(bw * scale).toFixed(1)}px`;
    b.style.height = `${(bh * scale).toFixed(1)}px`;
    dots
      .get(p.id)
      .setAttribute(
        'transform',
        `translate(${((at(p.pos, f, 0, 2) / 10) * (120 / 105)).toFixed(2)} ${(80 - (at(p.pos, f, 1, 2) / 10) * (80 / 68)).toFixed(2)})`,
      );
  }
  if (me) {
    const words = paint.draw(picture, {
        me,
        people,
        f,
        fps: d.fps,
        teams: d.teams,
        left,
        top,
        scale,
        width: stage.clientWidth,
        height: stage.clientHeight,
      }),
      key = `${picture}|${chosen}|${Math.floor(t * 2)}`;
    if (key !== said) {
      said = key;
      $('paintNote').textContent = words;
    }
  }
  $('seek').value = t;
  $('now').textContent = `${clock(t)} / ${clock(d.seconds)}`;
  if (me) numbers(me, i, t);
}
function numbers(p, i, t) {
  const kmh = (p.v[i] / 10) * 3.6;
  $('far').textContent = metres(p.far[i]);
  $('speed').textContent = `${kmh.toFixed(1)}\u00a0km/h`;
  $('speedBar').style.width = `${Math.min(100, (kmh / 32) * 100).toFixed(0)}%`;
  $('top').textContent = `${p.top[i].toFixed(1)}\u00a0km/h`;
  $('fast').textContent = metres(p.fast[i]);
  $('bursts').textContent = p.bursts[i];
  const ahead = people.filter((q) => !q.keeper && q.far[i] > p.far[i]).length + 1;
  $('rank').textContent = p.keeper
    ? 'Goalkeeper'
    : i < d.fps * 5
      ? ''
      : `${ahead}${['th', 'st', 'nd', 'rd'][ahead % 100 > 10 && ahead % 100 < 14 ? 0 : ahead % 10] ?? 'th'} of 20 for distance so far`;
  const key = `${p.id}|${Math.floor(t)}`;
  if (key !== heatKey) {
    map.heat(p.spots.slice(0, Math.floor(t) + 1), p.most);
    heatKey = key;
  }
}
/** Everyone's running so far, longest first. */
let ranked = -1;
function table(i) {
  const second = Math.floor(i / d.fps);
  if (second === ranked) return;
  ranked = second;
  const list = people.filter((p) => !p.keeper).sort((a, b) => b.far[i] - a.far[i]),
    most = list[0].far[i] || 1;
  $('running').tBodies[0].innerHTML = list
    .map(
      (p, n) =>
        `<tr${p.id === chosen ? ' class="chosen"' : ''}><td>${n + 1}</td><th scope="row"><button type="button" data-id="${p.id}"><i style="background:${d.teams[p.team].colour}"></i>${p.name}</button></th><td>${p.top[i].toFixed(1)}</td><td>${p.bursts[i]}</td><td style="--w:${((p.far[i] / most) * 100).toFixed(0)}%">${metres(p.far[i])}</td></tr>`,
    )
    .join('');
}
function pick(id, quiet) {
  chosen = id;
  const p = people.find((q) => q.id === id);
  for (const q of people) {
    q.node.setAttribute('aria-pressed', q.id === id);
    dots.get(q.id).classList.toggle('chosen', q.id === id);
  }
  dots.get(id).parentNode.append(dots.get(id));
  $('who').textContent = p.name;
  $('whoTeam').style.background = d.teams[p.team].colour;
  $('whoNote').textContent = p.keeper
    ? `${d.teams[p.team].name} goalkeeper`
    : p.number
      ? `${d.teams[p.team].name}, number ${p.number}`
      : `${d.teams[p.team].name}. Shirt number not readable in the film.`;
  heatKey = '';
  ranked = -1;
  if (!quiet) setParams({ player: id });
  draw();
  table(from);
}
function loop() {
  const next = () => {
      draw();
      table(from);
      if (!film.paused) go();
    },
    go = () =>
      'requestVideoFrameCallback' in film
        ? film.requestVideoFrameCallback((_, m) => {
            draw(m.mediaTime);
            table(from);
            if (!film.paused) go();
          })
        : requestAnimationFrame(next);
  go();
}

async function open(id) {
  const root = $('viewer');
  film.pause();
  try {
    d = await getJSON(`data/university/${id}.json`);
  } catch {
    sorry(root);
    return;
  }
  const spare = [0, 0];
  for (const p of d.players)
    p.name = p.keeper
      ? `${d.teams[p.team].name} goalkeeper`
      : `${d.teams[p.team].name} ${p.number ?? `player ${String.fromCharCode(65 + spare[p.team]++)}`}`;
  people = d.players.map((p) => prepare(p, d.fps));
  plan();
  boxes.replaceChildren();
  $('map').replaceChildren();
  map = createPitch($('map'), 'Heatmap of the chosen player, with every player’s place on the pitch');
  dots = new Map();
  ranked = -1;
  heatKey = '';
  for (const p of people) {
    p.node = h(
      'button',
      { type: 'button', className: 'mark', title: p.name, onclick: () => pick(p.id) },
      h('span', {}, p.number ? String(p.number) : p.keeper ? 'GK' : p.name.slice(-1)),
    );
    p.node.style.setProperty('--shirt', d.teams[p.team].colour);
    p.node.setAttribute('aria-label', p.name);
    boxes.append(p.node);
    const g = el('g', { class: 'spot' }, map.svg);
    el('circle', { r: 1.9, fill: d.teams[p.team].colour }, g);
    dots.set(p.id, g);
  }
  paint ??= createPaint(film, d.size);
  said = '';
  film.poster = '';
  film.src = `/video/${id}.mp4`;
  $('seek').max = d.seconds;
  for (const a of document.querySelectorAll('[data-clip]'))
    a.dataset.clip === id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  $('clipTitle').textContent = `Running so far, ${d.teams[0].name} v ${d.teams[1].name}`;
  setParams({ match: id === $('viewer').dataset.first ? '' : id });
  const want = Number(param('player'));
  measure();
  pick(people.some((p) => p.id === want) ? want : (people.find((p) => p.number)?.id ?? 1), true);
}
film.onloadedmetadata = () => {
  film.playbackRate = Number($('speedPick').value);
  measure();
  draw(0);
};
film.onloadeddata = () => draw();
film.onplay = () => {
  $('play').textContent = 'Pause';
  loop();
};
film.onpause = () => {
  $('play').textContent = 'Play';
};
film.onseeked = () => {
  draw();
  table(from);
};
const toggle = () => (film.paused ? film.play().catch(() => {}) : film.pause());
$('play').onclick = toggle;
film.onclick = toggle;
$('seek').oninput = () => {
  film.currentTime = Number($('seek').value);
};
$('speedPick').onchange = () => {
  film.playbackRate = Number($('speedPick').value);
};
for (const r of document.querySelectorAll('[name=view]'))
  r.onchange = () => {
    zoom = Number(r.value) || 1;
    wide = r.value === '0';
    $('viewer').classList.toggle('wide', wide);
    measure();
    draw();
  };
for (const r of document.querySelectorAll('[name=paint]')) {
  r.onchange = () => {
    picture = r.value;
    setParams({ paint: picture === 'run' ? '' : picture });
    draw();
  };
  if (r.value === param('paint')) {
    r.checked = true;
    picture = r.value;
  }
}
$('showBoxes').onclick = () => {
  shown = !shown;
  boxes.classList.toggle('plain', !shown);
  $('showBoxes').setAttribute('aria-pressed', shown);
};
$('running').onclick = (e) => {
  const id = e.target.closest('[data-id]')?.dataset.id;
  if (id) pick(Number(id));
};
for (const a of document.querySelectorAll('[data-clip]'))
  a.onclick = (e) => {
    e.preventDefault();
    setParams({ player: '' });
    open(a.dataset.clip);
    $('viewer').scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  };
document.addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA|BUTTON|A/.test(e.target.tagName) && e.key === ' ') return;
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === ' ') {
    e.preventDefault();
    toggle();
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    film.currentTime = Math.max(0, film.currentTime + (e.key === 'ArrowLeft' ? -5 : 5));
  }
});
new ResizeObserver(() => {
  if (d) {
    measure();
    draw();
  }
}).observe(stage);
open(
  [...document.querySelectorAll('[data-clip]')].some((a) => a.dataset.clip === param('match'))
    ? param('match')
    : $('viewer').dataset.first,
);
