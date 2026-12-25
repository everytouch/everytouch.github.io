// The Film Room's home page: one film with every player tracked, the same moment on the map, and what the numbers say the teams are doing.
// The film is cut by engine/film_clips.mjs. The sums are in finds.js, which also writes the sentences on the page.
import { $, getJSON, h, sorry } from './site.js';
import { createPeople, dress } from './discs.js';
import { apart, boxAt, lineHeight, outfield, placeAt, shapeOf, speedOf } from './finds.js';
import { createPitch, el } from './pitch.js';
const root = $('roomfilm'),
  film = $('fwFilm'),
  ink = $('fwInk'),
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches,
  all = (q) => [...root.querySelectorAll(q)];
const FAST = 20,
  marks = all('[data-chapter]'),
  texts = all('[data-text]'),
  out = Object.fromEntries(all('[data-show]').map((n) => [n.dataset.show, n])),
  m0 = (v) => `${v.toFixed(0)}\u00a0m`,
  m1 = (v) => `${v.toFixed(1)}\u00a0m`,
  kmh = (v) => `${v.toFixed(0)}\u00a0km/h`;
let d,
  people,
  boxes,
  starts,
  now = -1;
const on = {};
const yard = ([x, y]) => [(x * 120) / 105, 80 - (y * 80) / 68],
  pts = (list) => list.map((p) => p.map((v) => v.toFixed(1)).join()).join(' ');
function chapter(i) {
  if (i === now) return;
  now = i;
  marks.forEach((b, k) => (k === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
  texts.forEach((t, k) => t.classList.toggle('on', k === i));
}
function draw(t) {
  const last = d.seconds * d.fps,
    f = Math.min(last, t * d.fps),
    i = Math.max(
      0,
      starts.findLastIndex((s) => t >= s),
    ),
    c = d.chapters[i],
    [W, H] = d.size,
    racing = c.key === 'race' && t <= c.to + 0.6;
  chapter(i);
  marks.forEach((b, k) => {
    const a = starts[k],
      z = starts[k + 1] ?? d.seconds;
    b.style.setProperty('--done', Math.min(1, Math.max(0, (t - a) / (z - a))).toFixed(3));
  });
  const lit = c.key === 'line' ? c.four : c.key === 'race' ? c.who : [c.who],
    feet = (k) => {
      const [x, y, w, h2] = boxAt(d, k, f);
      return [x + w / 2, y + h2];
    };
  const order = d.players
      .map((p, k) => [k, lit.includes(k) ? 99 : c.key === 'break' && p.team === 0 && !p.keeper ? speedOf(d, k, f) : 0])
      .sort((a, b) => b[1] - a[1]),
    taken = [],
    wide = root.querySelector('.fwfilm').clientWidth; // labels are placed in this order, and one that would cover another is left out
  order.forEach(([k]) => {
    const p = d.players[k],
      [x, y, w, h2] = boxAt(d, k, f),
      b = boxes[k],
      seen = x + w > 0 && x < W && y + h2 > 0 && y < H,
      v = speedOf(d, k, f),
      chase = c.key === 'break' && p.team === 0 && !p.keeper && v >= FAST;
    b.box.hidden = !seen;
    if (!seen) return;
    b.box.style.cssText = `left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%;width:${((w / W) * 100).toFixed(2)}%;height:${((h2 / H) * 100).toFixed(2)}%`;
    b.box.className = lit.includes(k) ? 'lit' : chase ? 'chase' : '';
    const say = chase || (lit.includes(k) && c.key !== 'line') ? kmh(v) : `${p.number ?? ''}`;
    if (b.tag.textContent !== say) b.tag.textContent = say;
    const half = say.length * 3.3 + 5,
      cx = ((x + w / 2) / W) * wide,
      top = (y / W) * wide,
      free = say && !taken.some(([a, z, u]) => cx - half < z && cx + half > a && Math.abs(u - top) < 16);
    if (free) taken.push([cx - half, cx + half, top]);
    b.tag.hidden = !free;
  });
  people.draw(
    d.players.map((p, k) => {
      const [x, y] = yard(placeAt(d, k, f));
      return { playerId: k, x, y };
    }),
  );
  d.players.forEach((_, k) => people.node.children[k].classList.toggle('lit', lit.includes(k)));
  // The drawing on top: a line through the back four, the gap in the race, or how far Red's last line has dropped.
  const joined = c.key === 'line' ? c.four : racing ? c.who : [];
  on.film.setAttribute('points', pts(joined.map(feet)));
  on.map.setAttribute('points', pts(joined.map((k) => yard(placeAt(d, k, f)))));
  on.trails.forEach((n, k) => {
    const who = c.key === 'line' ? undefined : lit[k];
    n.setAttribute(
      'points',
      who === undefined
        ? ''
        : pts(Array.from({ length: 16 }, (_, j) => yard(placeAt(d, who, Math.max(0, f - 15 + j))))),
    );
  });
  const height = lineHeight(d, 0, f),
    first = lineHeight(d, 0, starts[2] * d.fps),
    drop = c.key === 'break';
  on.then.setAttribute('d', drop ? `M${yard([first, 0])[0].toFixed(1)} 0V80` : '');
  on.nowline.setAttribute('d', drop ? `M${yard([height, 0])[0].toFixed(1)} 0V80` : '');
  on.names.forEach(([n], k) => {
    n.textContent = drop && first - height > 14 ? n.dataset.say : '';
    n.setAttribute('x', (yard([k ? height : first, 0])[0] + (k ? -1.5 : 1.5)).toFixed(1));
  });
  if (c.key === 'line') {
    const s = shapeOf(d, c.four, 0, f);
    out.gap.textContent = m1(s.gap);
    out.height.textContent = m0(s.height);
    out.wide.textContent = m0(s.wide);
  }
  if (c.key === 'race') {
    out.red.textContent = kmh(speedOf(d, c.who[0], f));
    out.cream.textContent = kmh(speedOf(d, c.who[1], f));
    out.apart.textContent = m1(apart(d, ...c.who, f));
  }
  if (drop) {
    out.runner.textContent = kmh(speedOf(d, c.who, f));
    out.drop.textContent = m0(height);
    out.back.textContent = outfield(d, 0).filter((k) => speedOf(d, k, f) >= FAST).length;
  }
}
function loop() {
  const go = () =>
      'requestVideoFrameCallback' in film
        ? film.requestVideoFrameCallback((_, m) => tick(m.mediaTime))
        : requestAnimationFrame(() => tick(film.currentTime)),
    tick = (t) => {
      draw(t);
      if (!film.paused) go();
    };
  go();
}
const play = () => film.play().catch(() => {});
try {
  d = await getJSON('data/film-room.json');
  starts = d.chapters.map((c) => c.from);
  const map = $('fwMap'),
    pitch = createPitch(map, 'The same moment on the pitch, seen from above'),
    name = (p) => `${d.teams[p.team].name} ${p.keeper ? 'goalkeeper' : (p.number ?? 'player')}`;
  dress(
    map,
    d.teams.map((t) => t.colour),
  );
  on.then = el('path', { class: 'linethen' }, pitch.svg);
  on.nowline = el('path', { class: 'linenow' }, pitch.svg);
  on.trails = [0, 1].map(() => el('polyline', { class: 'scorertrail' }, pitch.svg));
  on.map = el('polyline', { class: 'joined' }, pitch.svg);
  on.film = el('polyline', { class: 'joined' }, ink);
  on.names = ['Start', 'Now'].map((say, k) => {
    const n = el('text', { class: 'linename', y: 77.5, 'text-anchor': k ? 'end' : 'start' }, pitch.svg);
    n.dataset.say = say;
    return [n];
  });
  people = createPeople(
    pitch,
    d.players.map((p, k) => ({
      id: k,
      side: p.team ? 'away' : 'home',
      number: p.number,
      name: name(p),
      shortName: name(p),
      goalkeeper: p.keeper,
      blank: true,
    })),
    { r: 2.7 },
  );
  boxes = d.players.map((p) => {
    const tag = h('span', {}, p.number ?? ''),
      box = h('i', { title: name(p) }, tag);
    $('fwBoxes').append(box);
    return { box, tag };
  });
  film.onplay = () => {
    $('fwPlay').textContent = 'Pause';
    loop();
  };
  film.onpause = () => {
    $('fwPlay').textContent = 'Play';
  };
  film.onseeked = () => draw(film.currentTime);
  film.src = '/video/film-room.mp4';
  draw(0);
  $('fwPlay').onclick = () => {
    if (film.paused) {
      delete film.dataset.held;
      play();
    } else {
      film.pause();
      film.dataset.held = '1';
    }
  };
  marks.forEach((b, i) => {
    b.onclick = () => {
      film.currentTime = starts[i];
      draw(starts[i]);
      if (!calm && !film.dataset.held) play();
    };
  });
  all('[data-layer]').forEach((b) => {
    b.onclick = () => {
      const off = b.getAttribute('aria-pressed') === 'true';
      b.setAttribute('aria-pressed', String(!off));
      root.classList.toggle(`no-${b.dataset.layer}`, off);
    };
  });
  if (!calm)
    new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) film.pause();
        else if (!film.dataset.held) play();
      },
      { threshold: 0.25 },
    ).observe(film);
} catch {
  sorry($('fwMap'));
}
