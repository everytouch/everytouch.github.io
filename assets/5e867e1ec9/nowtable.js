// The table of the season being played: pointing at a square says the place and how often the club ends there.
import './site.js';
import { ordinal } from './views.js';
import { percent } from './odds.js';
const tip = document.createElement('p');
tip.className = 'striptip';
tip.hidden = true;
document.body.append(tip);
let on = null;
function show(cell) {
  if (cell === on) return;
  on = cell;
  tip.hidden = !cell;
  if (!cell) return;
  const place = [...cell.parentElement.children].indexOf(cell) + 1,
    b = cell.getBoundingClientRect();
  tip.textContent = `${ordinal(place)}: ${percent(Number(cell.dataset.p ?? 0))}`;
  tip.style.left = `${Math.min(innerWidth - tip.offsetWidth - 8, Math.max(8, b.left + b.width / 2 - tip.offsetWidth / 2)) + scrollX}px`;
  tip.style.top = `${b.top - tip.offsetHeight - 6 + scrollY}px`;
}
document.addEventListener('pointerover', (e) => show(e.target.closest?.('.finish i') ?? null));
document.addEventListener('pointerdown', (e) => show(e.target.closest?.('.finish i') ?? null));
addEventListener('scroll', () => show(null), { passive: true });
