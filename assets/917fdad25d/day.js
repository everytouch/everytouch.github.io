// "On this day": the results worth remembering from one date, leagues since 2010 and cups since 1992.
import { $, LEAGUES, matchURL, param, setParams, sorry, years } from './site.js';
import { fixture } from './views.js';
import { dayOf, keyOf } from './days.js';
const YEAR = 2024,
  today = new Date(),
  at = (k) => new Date(YEAR, Number(k.slice(0, 2)) - 1, Number(k.slice(3)), 12),
  name = (d) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }); // 2024 has a February 29
const asked = param('day'),
  valid = /^\d\d-\d\d$/.test(asked ?? '') && keyOf(at(asked)) === asked;
let shown = at(valid ? asked : keyOf(today)),
  turn = 0;
function row(m) {
  const link = m.cup ? `/cups/${m.cup}/${m.season}/` : matchURL({ ...m, homeShort: m.home, awayShort: m.away }),
    where = m.cup
      ? `${m.name}${m.round ? ` ${m.round.toLowerCase()}` : ''} ${years(m.season)}`
      : `${LEAGUES[m.league].name} ${years(m.season)}`;
  const line = fixture({
    ...m,
    homeShort: m.home,
    awayShort: m.away,
    homeScore: m.score[0],
    awayScore: m.score[1],
    league: m.league ?? 'england',
  }).replace(/href="[^"]*"/, `href="${link}"`);
  return `<div class="dayrow"><span>${m.date.slice(0, 4)}</span>${line}<p>${where}${m.pens ? `, ${m.pens.join('–')} on penalties` : ''}${m.why ? `. ${m.why}` : ''}</p></div>`;
}
async function draw() {
  const mine = ++turn,
    d = await dayOf(shown).catch(() => null);
  if (mine !== turn) return;
  if (!d) {
    sorry($('days'));
    return;
  }
  $('dayTitle').textContent = name(shown);
  $('dayNote').hidden = d.from === d.asked;
  $('dayNote').textContent = `No match here was played on ${name(shown)}. These are from ${name(at(d.from))}.`;
  $('days').innerHTML = d.list.map(row).join('');
  const now = keyOf(shown) === keyOf(today);
  $('today').hidden = now;
  setParams({ day: now ? '' : keyOf(shown) });
}
const step = (n) => {
  shown = new Date(YEAR, shown.getMonth(), shown.getDate() + n, 12);
  draw();
};
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('today').onclick = () => {
  shown = at(keyOf(today));
  draw();
};
draw();
