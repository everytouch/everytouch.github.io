// The small heatmap pitch shown with the film, floating in its own window, and on the home page.
import { h } from './site.js';
import { createPitch, el } from './pitch.js';
import { createBall } from './ball.js';
import { createPeople, dress, kits } from './discs.js';
/** clubs: names for the key under the map. onPick(playerId): makes the players clickable. touches: marks recent touches. */
export function createCornerMap(tr, { clubs, onPick, touches: marked } = {}) {
  const holder = h('div', {}),
    who = h('span', {}),
    clock = h('b', {}),
    ends = h('p', { className: 'ends-key' }),
    node = h(
      'div',
      { className: `corner${onPick ? ' live-dots' : ''}` },
      holder,
      ...(clubs ? [ends] : []),
      h('p', {}, who, clock),
    );
  const pitch = createPitch(holder, 'Small map of the pitch: a numbered circle for every player, and the ball');
  if (clubs) dress(node, kits(clubs.home, clubs.away));
  const marks = marked ? el('g', { class: 'marks' }, pitch.svg) : null,
    people = createPeople(pitch, tr.players, { r: 3.3, onPick }),
    ball = createBall(pitch, tr, 2);
  let heatKey = '',
    markKey = '',
    facing = null;
  const team = (side, right) =>
    h(
      'span',
      {},
      h('i', { className: side }),
      clubs[side],
      h('b', { title: right ? 'Attacking to the right' : 'Attacking to the left' }, right ? '→' : '←'),
    );
  function face(turned) {
    // the home team's goal is on the left unless the map is turned
    facing = turned;
    pitch.box.classList.toggle('turned', turned);
    if (clubs) ends.replaceChildren(team('home', !turned), team('away', turned));
  }
  return {
    node,
    /** points: what to draw as heat, on a scale up to `most`. turned: the film shows the home team attacking left. touches: recent ones to mark, as { t, x, y, side }. */
    draw(t, playerId, { points, most, text = '', speed = 1, turned = false, fade = true, touches = [] }) {
      const on = tr.onBall(t);
      if (turned !== facing) face(turned);
      people.draw(tr.positionsAt(t), { on, chosen: playerId, fade, turned });
      const seen = `${touches.length}|${touches[0]?.t}|${touches.at(-1)?.t}`;
      if (marks && seen !== markKey) {
        marks.replaceChildren(
          ...touches.map((q) => {
            const c = el('circle', { cx: q.x, cy: q.y, r: 1.5, class: q.side });
            c.style.opacity = Math.max(0.45, 1 - (t - q.t) / 90).toFixed(2);
            return c;
          }),
        );
        markKey = seen;
      }
      ball.draw(t, speed, people.circle(on[0]));
      const key = `${playerId}|${points.length}|${points[0]?.t}|${points.at(-1)?.t}|${most}`;
      if (key !== heatKey) {
        pitch.heat(points, most);
        heatKey = key;
      }
      if (who.textContent !== text) who.textContent = text;
      clock.textContent = tr.clockAt(t);
    },
  };
}
