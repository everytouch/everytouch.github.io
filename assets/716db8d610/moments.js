// The list of goals, big chances and other shots. Pressing one takes the film and the map there.
import { h, shirt } from './site.js';
import { keyMoments } from './words.js';
export const LEAD = 10; // start this many seconds before a moment
const KIND = { goal: 'Goal', big: 'Big chance', shot: 'Shot' };
export function createMoments(root, tr, clubs, minute, go) {
  const rated = tr.stats.some((s) => s.key === 'xg'), all = keyMoments(tr), list = h('ol', { className: 'moments' }), box = h('div', { className: 'tall', tabIndex: 0, role: 'region', ariaLabel: 'Key moments' }, list), only = h('input', { type: 'checkbox', id: 'everyShot' });
  const rows = all.map((m) => { const b = h('button', { type: 'button', onclick: () => go(m) }, h('time', {}, minute(m.t)), m.playerId ? shirt(clubs[m.side], 18) : '', h('span', {}, m.text), h('small', {}, m.score ?? (m.kind === 'big' && !rated ? 'Saved' : KIND[m.kind]))), li = h('li', { className: `is-${m.kind}` }, b); return { m, li }; });
  const big = rows.filter((r) => r.m.kind !== 'shot').length; only.checked = !big;
  const show = () => { list.replaceChildren(...rows.filter((r) => only.checked || r.m.kind !== 'shot').map((r) => r.li)); }; only.onchange = show; show();
  root.append(h('p', { className: 'note' }, `Pick one to watch it.${rated ? ' A big chance is a shot that is scored at least 1 time in 5.' : ''}`), h('label', { className: 'every' }, only, ` All ${all.length} shots`), box);
  let on = null;
  return { draw(t) {
    const now = rows.findLast((r) => t >= r.m.t - LEAD - 0.5 && t < r.m.t + 8 && t < tr.duration && r.li.isConnected) ?? null; if (now === on) return;
    on?.li.classList.remove('on'); now?.li.classList.add('on'); on = now;
    if (now && !box.matches(':hover, :focus-within') && box.clientHeight) { const top = now.li.offsetTop - box.offsetTop; if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 60) box.scrollTop = top - 80; }
  } };
}
