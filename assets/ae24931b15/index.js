// The home page: today's match. The day number picks it from a fixed list, so everyone gets the same one until midnight.
import { $, LEAGUES, getJSON, matchURL, years } from './site.js';
import { clubTag, day } from './views.js';
const now = new Date(), root = $('live');
const dayNumber = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
const list = await getJSON('data/daily.json').catch(() => null);
if (list) {
  const m = list[dayNumber(now) % list.length], url = matchURL({ ...m, homeShort: m.home, awayShort: m.away }), [home, away] = m.score;
  $('todayMeta').textContent = `${LEAGUES[m.league].name} ${years(m.season)}, ${day(m.date, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  $('liveHome').innerHTML = clubTag(m.home, 22); $('liveAway').innerHTML = clubTag(m.away, 22); $('liveScore').textContent = `${home} – ${away}`; for (const a of document.querySelectorAll('[data-today]')) a.href = url;
  $('todayStats').innerHTML = [['Shots', 0], ['On target', 0], ['Expected goals', 2], ['Possession', 0, '%']].map(([label, digits, unit = ''], i) => { const [a, b] = m.stats[i], share = a + b ? (a / (a + b)) * 100 : 50; return `<div><dt>${label}</dt><dd>${a.toFixed(digits)}${unit}</dd><i style="--a:${share.toFixed(1)}%" aria-hidden="true"></i><dd>${b.toFixed(digits)}${unit}</dd></div>`; }).join('');
  root.classList.add('ready');
  if ($('liveMap')) { root.dataset.match = m.id; root.dataset.player = m.star[0]; (await import('./live.js')).startLive(root); }
}
