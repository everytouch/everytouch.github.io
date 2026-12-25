// The Film Room's opening: one short film seen four ways, each adding to the last. The film alone, a box on every player,
// the same moment on the map, then the numbers that come out of it. Cut by engine/film_clips.mjs.
import { $, h, getJSON, sorry } from './site.js';
import { createPitch, el } from './pitch.js';
const root = $('fourways'), film = $('fwFilm'), steps = [...root.querySelectorAll('[data-step]')], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const AT = [0, 4, 8, 11], SAY = ['One fixed camera films the whole pitch. This is a corner of its picture.', 'Researchers marked every player in every frame. The numbers were read from the shirts.', 'The camera was matched to the lines on the pitch, so each box has a place on the map. Faded players are outside this picture.', 'Places over time give distance and speed. Watch number 31 in cream.'];
let d = null, step = 0, own = false, boxes = [], dots = [], trail;
const at = (list, f, k, n) => { const i = Math.min(list.length / n - 1, Math.floor(f)), j = Math.min(list.length / n - 1, i + 1), a = list[i * n + k]; return a + (list[j * n + k] - a) * (f - i); };
const place = (p, f) => [(at(p.pos, f, 0, 2) / 10) * (120 / 105), 80 - (at(p.pos, f, 1, 2) / 10) * (80 / 68)];
function show(n) { step = n; root.dataset.step = n; steps.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n))); $('fwSay').textContent = SAY[n]; }
function draw(t) {
  if (!own) { const n = AT.findLastIndex((x) => t >= x); if (n !== step) show(n); } // plays through the steps until the visitor picks one
  const f = Math.min(d.seconds * d.fps, t * d.fps), i = Math.floor(f), [W, H] = d.size, me = d.players[d.follow];
  d.players.forEach((p, k) => {
    const [x, y, w, hh] = [0, 1, 2, 3].map((q) => at(p.box, f, q, 4)), seen = x + w > 0 && x < W && y + hh > 0 && y < H, b = boxes[k]; b.hidden = !seen;
    if (seen) b.style.cssText = `left:${((x / W) * 100).toFixed(2)}%;top:${((y / H) * 100).toFixed(2)}%;width:${((w / W) * 100).toFixed(2)}%;height:${((hh / H) * 100).toFixed(2)}%`;
    const [px, py] = place(p, f); dots[k].setAttribute('transform', `translate(${px.toFixed(2)} ${py.toFixed(2)})`); dots[k].classList.toggle('unseen', !seen);
  });
  trail.setAttribute('points', Array.from({ length: 21 }, (_, j) => place(me, Math.max(0, f - 20 + j)).map((v) => v.toFixed(2)).join()).join(' '));
  let far = 0, top = 0; for (let j = 1; j <= i; j++) { far += me.v[j] / 10 / d.fps; top = Math.max(top, me.v[j] * 0.36); }
  const here = [me.pos[i * 2], me.pos[i * 2 + 1]], near = Math.min(...d.players.filter((p) => p.team !== me.team && !p.keeper).map((p) => Math.hypot(p.pos[i * 2] - here[0], p.pos[i * 2 + 1] - here[1]) / 10));
  const now = at(me.v, f, 0, 1) * 0.36; $('fwSpeed').textContent = `${Math.round(now)} km/h`; $('fwTop').textContent = `${Math.round(Math.max(top, now))} km/h`; $('fwFar').textContent = `${Math.round(far)} m`; $('fwNear').textContent = `${Math.round(near)} m`;
}
function loop() { const go = () => ('requestVideoFrameCallback' in film ? film.requestVideoFrameCallback((_, m) => tick(m.mediaTime)) : requestAnimationFrame(() => tick(film.currentTime))), tick = (t) => { draw(t); if (!film.paused) go(); }; go(); }
const play = () => film.play().catch(() => {});
try {
  d = await getJSON('data/film-room.json'); const pitch = createPitch($('fwMap'), 'The same moment on the pitch, seen from above'); trail = el('polyline', { class: 'scorertrail' }, pitch.svg);
  d.players.forEach((p, k) => {
    const name = `${d.teams[p.team].name} ${p.keeper ? 'goalkeeper' : p.number ?? ''}`.trim(), b = h('i', { title: name, className: k === d.follow ? 'chosen' : '' }, p.number ? h('span', {}, p.number) : ''); boxes.push(b); $('fwBoxes').append(b);
    const g = el('g', { class: `man${k === d.follow ? ' scorer' : ''}` }, pitch.svg); el('circle', { r: 2.1, fill: d.teams[p.team].colour }, g); el('title', {}, g).textContent = name; dots.push(g);
  });
  show(0); draw(0); film.onplay = () => { $('fwPlay').textContent = 'Pause'; loop(); }; film.onpause = () => { $('fwPlay').textContent = 'Play'; }; film.onseeked = () => draw(film.currentTime);
  film.src = '/video/film-room.mp4'; $('fwPlay').onclick = () => { if (film.paused) play(); else { film.pause(); film.dataset.held = '1'; } };
  steps.forEach((b, n) => { b.onclick = () => { own = true; show(n); if (film.paused && !calm) play(); draw(film.currentTime); }; });
  if (calm) { own = true; show(3); film.currentTime = 12.6; } else new IntersectionObserver(([e]) => { if (!e.isIntersecting) film.pause(); else if (!film.dataset.held) play(); }).observe(film);
} catch { sorry($('fwMap')); }
