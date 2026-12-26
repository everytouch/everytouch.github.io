// The list of a match's biggest moments: every goal and the attacks that came closest. Pressing one plays it.
import { h, shirt } from './site.js';
import { keyMoments, shotLine } from './words.js';
export const LEAD = 10; // start this many seconds before a moment picked from the timeline

/** A chance the way fans say it: "1 in 4". */
export const chance = (v) => (v >= 0.6 ? `${Math.round(v * 100)}%` : `1 in ${Math.round(1 / v)}`);
const toGoal = (a) => Math.round(Math.hypot((120 - a.x) * 0.875, (40 - a.y) * 0.85));

/** Adds words to the highlights from danger.js: { ...clip, text, label, playerId }. */
export function tellClips(tr, clips) {
  const known = keyMoments(tr);
  return clips.map((c) => {
    if (c.goal) {
      const m = known.find((k) => k.kind === 'goal' && k.side === c.side && Math.abs(k.t - c.goal.t) < 8);
      return { ...c, text: m?.text ?? 'Goal', label: m?.score ?? 'Goal', playerId: c.goal.playerId };
    }
    const { peak, shot, best } = c.attack,
      hit =
        shot && Math.abs(shot.t - c.t) < 0.01
          ? tr.actions.find((a) => a.type === 'Shot' && a.t === shot.t && a.playerId === shot.playerId)
          : null,
      who = hit ?? peak;
    return {
      ...c,
      text: hit
        ? shotLine(tr, hit)
        : `${tr.player(peak.playerId).shortName} gets the ball ${toGoal(peak)}\u00a0m from goal`,
      label: chance(best),
      playerId: who.playerId,
    };
  });
}

/** on: { play(clip index), go(moment) } */
export function createMoments(root, tr, clubs, minute, clips, on) {
  const others = keyMoments(tr).filter((m) => clips.every((c) => m.t < c.from || m.t > c.to)),
    list = h('ol', { className: 'moments' }),
    box = h('div', { className: 'tall', tabIndex: 0, role: 'region', ariaLabel: 'Biggest moments' }, list),
    every = h('input', { type: 'checkbox', id: 'everyShot' });
  const row = (m, small, go) => {
    const b = h(
      'button',
      { type: 'button', onclick: go },
      h('time', {}, minute(m.t)),
      m.playerId ? shirt(clubs[m.side], 18) : '',
      h('span', {}, m.text),
      h('small', {}, small),
    );
    return {
      from: m.from ?? m.t - LEAD,
      to: m.to ?? m.t + 3,
      t: m.t,
      li: h('li', { className: m.goal ? 'is-goal' : '' }, b),
    };
  };
  const main = clips.map((c, i) => row(c, c.label, () => on.play(i))),
    rest = others.map((m) => row(m, 'Shot', () => on.go(m)));
  let rows = main;
  const show = () => {
    rows = every.checked ? [...main, ...rest].sort((a, b) => a.t - b.t) : main;
    list.replaceChildren(...rows.map((r) => r.li));
  };
  every.onchange = show;
  show();
  root.append(
    h(
      'p',
      { className: 'note' },
      'Every goal, and the attacks that came closest. “1 in 4” means 1 in 4 attacks that get the ball there end in a goal.',
    ),
    others.length ? h('label', { className: 'every' }, every, ' Every other shot too') : '',
    box,
  );
  let lit = null;
  return {
    draw(t) {
      const now = t < tr.duration ? (rows.findLast((r) => t >= r.from - 0.5 && t < r.to + 1) ?? null) : null;
      if (now === lit) return;
      lit?.li.classList.remove('on');
      now?.li.classList.add('on');
      lit = now;
      if (now && !box.matches(':hover, :focus-within') && box.clientHeight) {
        const top = now.li.offsetTop - box.offsetTop;
        if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 60) box.scrollTop = top - 80;
      }
    },
  };
}
