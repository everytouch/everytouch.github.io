// Every shot on one pitch, filling in as the match plays. Circle area grows with the chance; goals are filled.
import { h } from './site.js';
import { createPitch, el } from './pitch.js';
export function createShots(holder, tr, clubs) {
  const rated = tr.stats.some((s) => s.key === 'xg');
  const { box, svg, canvas } = createPitch(
      holder,
      `Every shot: ${clubs.home} attack to the right, ${clubs.away} to the left`,
    ),
    note = h('p', { className: 'note', role: 'status' }),
    idle = 'Point at a shot, or tap it, to see who took it.';
  canvas.remove();
  box.classList.add('plain');
  for (const [x, anchor, text] of [
    [120, 'end', `${clubs.home} →`],
    [0, 'start', `← ${clubs.away}`],
  ])
    el('text', { x, y: -1.2, class: 'dir', 'text-anchor': anchor }, svg).textContent = text;
  const marks = [...tr.shots]
    .sort((a, b) => a.goal - b.goal || b.xg - a.xg)
    .map((s) => {
      const about = `${tr.player(s.playerId).name} ${s.goal ? 'scored' : 'shot'} at ${tr.clockAt(s.t)}${rated ? `, a chance worth ${s.xg.toFixed(2)} goals` : ''}`,
        c = el(
          'circle',
          {
            cx: s.x,
            cy: s.y,
            r: (rated ? 0.8 + Math.sqrt(s.xg) * 3.6 : 1.5).toFixed(2),
            class: s.goal ? 'shot scored' : 'shot',
          },
          svg,
        );
      c.onpointerenter = c.onclick = () => {
        note.textContent = `${about}.`;
      };
      c.onpointerleave = (e) => {
        if (e.pointerType === 'mouse') note.textContent = idle;
      };
      return [s.t, c];
    });
  note.textContent = idle;
  holder.append(note);
  return {
    draw(t) {
      for (const [at, c] of marks) c.style.display = at <= t ? '' : 'none';
    },
  };
}
