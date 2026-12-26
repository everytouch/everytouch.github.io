// The play-offs of an English league season: two semi-finals over two legs, and the final. Used by the page builder and in the browser.
import { clubURL, shirtSVG } from './clubs.js';
import { day, esc, joined } from './views.js';
const who = (t, size = 22) => `<a href="${clubURL(t)}">${shirtSVG(t, size)}${t}</a>`,
  minute = (g) =>
    `${g.at.replace('+', '+')}'${g.kind === 'pen' || g.kind === 'pen.' ? ' pen.' : g.kind === 'o.g.' || g.kind === 'og' ? ' o.g.' : ''}`;
/** One semi-final: a small table with both legs and the total, the winner in bold. */
function semi(s) {
  const goals = (club, leg) => leg.score[leg.home === club ? 0 : 1],
    pens = s.pens ?? s.legs.find((l) => l.pens)?.pens,
    extra = s.legs.some((l) => l.extra);
  return `<table class="playin"><caption>Semi-final</caption><thead><tr><th scope="col"><span class="hidden">Club</span></th>${s.legs.map((l) => `<th scope="col">${day(l.date, { day: 'numeric', month: 'short' })}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${s.clubs.map((c, i) => `<tr${c === s.winner ? ' class="through"' : ''}><th scope="row">${who(c)}</th>${s.legs.map((l) => `<td>${goals(c, l)}</td>`).join('')}<td><b>${s.total[i]}</b></td></tr>`).join('')}</tbody></table>${pens || extra || s.note ? `<p class="note">${s.note ? esc(s.note) : `${pens ? `${s.winner} won ${Math.max(...pens)}–${Math.min(...pens)} on penalties.` : 'After extra time.'}`}</p>` : ''}`;
}
export function playoffHTML(p, prize) {
  const f = p.final,
    scorers = (i) => (f.goals?.[i] ?? []).map((x) => `${esc(x.name)} ${x.goals.map(minute).join(', ')}`).join('<br>');
  return `<div class="playoffs"><div class="semis">${p.semis.map((s) => `<div>${semi(s)}</div>`).join('')}</div>
<div class="decider"><h3>Final</h3><p class="note">${f.stadium ? `${esc(f.stadium)}, ` : ''}${day(f.date)}</p><div class="finalscore"><span>${who(f.home, 34)}<small>${scorers(0)}</small></span><b>${f.score[0]}–${f.score[1]}</b><span>${who(f.away, 34)}<small>${scorers(1)}</small></span></div><p>${f.pens ? joined(`${f.winner} won ${Math.max(...f.pens)}–${Math.min(...f.pens)} on penalties and went up to ${prize}.`) : `${f.winner} went up to ${prize}${f.extra ? ' after extra time' : ''}.`}</p></div></div>`;
}
