// The small heatmap pitch shown with the film, floating in its own window, and on the home page.
import { h } from './site.js';
import { createPitch, el } from './pitch.js';
import { createBall } from './ball.js';
/** clubs: names for the key under the map. onPick(playerId): makes the players clickable. names: writes the name of whoever has the ball, and marks recent touches. */
export function createCornerMap(tr, { clubs, onPick, names } = {}) {
  const holder = h('div', {}), who = h('span', {}), clock = h('b', {}), ends = h('p', { className: 'ends-key' }), node = h('div', { className: `corner${onPick ? ' live-dots' : ''}` }, holder, ...(clubs ? [ends] : []), h('p', {}, who, clock));
  const pitch = createPitch(holder, 'Small heatmap pitch with numbered players');
  const marks = names ? el('g', { class: 'marks' }, pitch.svg) : null, dots = new Map(tr.players.map((p) => {
    const g = el('g', { class: `disc ${p.side}` }, pitch.svg); el('circle', { r: 3.3 }, g); el('text', { y: 0.15 }, g).textContent = p.number; if (names) el('text', { y: 6.4, class: 'saying' }, g).textContent = p.shortName;
    if (onPick) { el('title', {}, g).textContent = p.goalkeeper ? `${p.name}, goalkeeper` : `Follow ${p.name}`; if (!p.goalkeeper) { el('circle', { r: 5.2, class: 'hit' }, g); g.classList.add('pick'); g.addEventListener('click', () => onPick(p.id)); } }
    return [p.id, g];
  })); const ball = createBall(pitch, tr, 2.3);
  let heatKey = '', markKey = '', facing = null;
  const team = (side, right) => h('span', {}, h('i', { className: side }), clubs[side], h('b', { title: right ? 'Attacking to the right' : 'Attacking to the left' }, right ? '→' : '←'));
  function face(turned) { // the home team's goal is on the left unless the map is turned
    facing = turned; pitch.box.classList.toggle('turned', turned); if (clubs) ends.replaceChildren(team('home', !turned), team('away', turned));
  }
  return {
    node,
    /** points: what to draw as heat, on a scale up to `most`. turned: the film shows the home team attacking left. touches: recent ones to mark, as { t, x, y, side }. */
    draw(t, playerId, { points, most, text = '', speed = 1, turned = false, fade = true, touches = [] }) {
      const now = new Map(tr.positionsAt(t).map((n) => [n.playerId, n])), on = tr.onBall(t); if (turned !== facing) face(turned);
      for (const [id, g] of dots) { const n = now.get(id); g.style.display = n ? '' : 'none'; if (!n) continue; g.setAttribute('transform', `translate(${n.x.toFixed(2)} ${n.y.toFixed(2)})`); g.classList.toggle('chosen', id === playerId); g.classList.toggle('dim', fade && id !== playerId && !on.includes(id)); if (names) { g.classList.toggle('guess', n.estimated); const has = id === on[0]; if (has !== g.classList.contains('onball')) { g.classList.toggle('onball', has); if (has) pitch.svg.querySelector('.ball').before(g); } } }
      const marked = `${touches.length}|${touches[0]?.t}|${touches.at(-1)?.t}`; if (marks && marked !== markKey) { marks.replaceChildren(...touches.map((q) => { const c = el('circle', { cx: q.x, cy: q.y, r: 1.5, class: q.side }); c.style.opacity = Math.max(0.45, 1 - (t - q.t) / 90).toFixed(2); return c; })); markKey = marked; }
      ball.draw(t, speed);
      const key = `${playerId}|${points.length}|${points[0]?.t}|${points.at(-1)?.t}|${most}`; if (key !== heatKey) { pitch.heat(points, most); heatKey = key; }
      if (who.textContent !== text) who.textContent = text; clock.textContent = tr.clockAt(t);
    },
  };
}
