// The line under the film and the pitch that says what is happening: "Busquets passes to Iniesta".
// Lines stay up long enough to read. When several things happen in that time, the most important one is shown.
import { h, shirt } from './site.js';
import { pickLine } from './words.js';
const HOLD = { 1: 850, 2: 1600, 3: 2600, 4: 5000 }; // how long a line stays, in milliseconds, by importance
/** idle(): what to say at full time. */
export function createNow(holder, tr, clubs, lines, idle = () => 'Press Play, or pick a moment, to follow the match.') {
  const clock = h('b', {}),
    badge = h('span', { className: 'who-side' }),
    text = h('span', { className: 'what' });
  holder.className = 'now';
  holder.replaceChildren(clock, badge, text);
  const kits = { home: shirt(clubs.home, 15), away: shirt(clubs.away, 15) };
  let shown = null,
    until = 0,
    was = -1;
  const put = (line, ms) => {
    shown = line;
    until = ms + (line ? HOLD[line.rank] : 0);
    text.textContent = line?.text ?? '';
    badge.replaceChildren(...(line?.playerId ? [kits[tr.player(line.playerId).side]] : []));
    holder.classList.toggle('is-goal', line?.rank === 4);
  };
  return {
    draw(t, speed, playing) {
      const ms = performance.now(),
        over = t >= tr.duration;
      clock.textContent = over ? '' : tr.clockAt(t);
      if (over) {
        if (shown || text.textContent !== idle()) {
          put(null, ms);
          text.textContent = idle();
        }
        was = -1;
        return;
      }
      const jumped = was < 0 || t < was || t - was > Math.max(4, speed); // a jump on the timeline, not play
      if (jumped) {
        put(pickLine(lines, t), ms);
        was = t;
        return;
      }
      if (ms < until && playing) {
        const next = pickLine(lines, t, was);
        if (!next || next.rank <= (shown?.rank ?? 0)) return;
      } // something bigger does not wait
      const line = pickLine(lines, t, was, speed > 10 ? 2 : 1);
      if (line && line !== shown) {
        put(line, ms);
        was = t;
      } else if (ms >= until) {
        was = t;
        if (shown && t - shown.t > Math.max(12, speed * 4)) put(null, ms);
      }
    },
  };
}
