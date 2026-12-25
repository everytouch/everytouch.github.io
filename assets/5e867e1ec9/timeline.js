// How a match went, from the minute of every goal: a strip that shows who was ahead and for how long, and the goals one by one.
// Works from scorers alone, so it fits any match on the site that has them. Used by cup reports and league results.
import { esc } from './views.js';
import { hasColors, matchColors, shirtSVG } from './clubs.js';

const minute = (at) => Number.parseInt(at, 10),
  order = (at) => minute(at) * 100 + Number(String(at).split('+')[1] ?? 0);
/** Every goal in order with the score after it, or null when the list does not add up to the score. */
export function goalsOf(m) {
  if (!m.goals || m.homeScore === null) return null;
  const list = m.goals
      .flatMap((side, i) =>
        side.flatMap((p) => p.goals.map((g) => ({ side: i, name: p.name, at: g.at, kind: g.kind }))),
      )
      .filter((g) => g.at)
      .sort((a, b) => order(a.at) - order(b.at)),
    score = [0, 0];
  for (const g of list) {
    score[g.side]++;
    g.score = [...score];
  }
  return score[0] === m.homeScore && score[1] === m.awayScore ? list : null;
}
/** Minutes level, with the home club ahead and with the away club ahead. Stoppage time is not counted. */
export function spells(goals, total) {
  const cuts = [
      { t: 0, d: 0 },
      ...goals.map((g) => ({ t: Math.min(total, minute(g.at)), d: Math.sign(g.score[0] - g.score[1]) })),
    ],
    out = [];
  cuts.forEach((c, i) => {
    const end = cuts[i + 1]?.t ?? total;
    const last = out.at(-1);
    if (last && last.d === c.d) last.to = end;
    else out.push({ from: c.t, to: end, d: c.d });
  });
  const sum = (d) => out.filter((x) => x.d === d).reduce((n, x) => n + x.to - x.from, 0);
  return { parts: out, level: sum(0), home: sum(1), away: sum(-1) };
}
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
  word = (n) => WORDS[n] ?? n;
/** What a goal did to the game, in a few words. */
function did(g, i, goals, names) {
  const own = g.score[g.side],
    other = g.score[1 - g.side],
    club = names[g.side];
  if (own === other) return 'Level';
  if (own < other)
    return `${other - own === 1 ? 'One' : word(other - own).replace(/^./, (c) => c.toUpperCase())} behind`;
  if (own - other > 1) return `${club} ${word(own - other)} ahead`;
  return goals.slice(0, i).some((x) => x.score[g.side] > x.score[1 - g.side])
    ? `${club} back in front`
    : `${club} in front`;
}
const KIND = { pen: ' (penalty)', og: ' (own goal)' },
  plural = (n) => `${n} minute${n === 1 ? '' : 's'}`;
/** The strip and the list for one match. Empty when the source has no scorers for it. */
export function timeline(m, { title = '', total: length = 0 } = {}) {
  const goals = goalsOf(m);
  if (!goals?.length) return '';
  const total = length || (m.extra || m.pens || goals.some((g) => minute(g.at) > 90) ? 120 : 90),
    names = [m.homeShort, m.awayShort],
    s = spells(goals, total),
    colors = matchColors(...names.map((n) => (hasColors(n) ? n : '')));
  if (!hasColors(names[0])) colors[0] = '#4c6b5d';
  if (!hasColors(names[1])) colors[1] = colors[0] === '#8592a3' ? '#26323f' : '#8592a3';
  const say = [
      s.home && `${names[0]} ahead for ${plural(s.home)}`,
      s.away && `${names[1]} ahead for ${plural(s.away)}`,
      s.level && `level for ${plural(s.level)}`,
    ]
      .filter(Boolean)
      .join(', '),
    pct = (t) => `${((t / total) * 100).toFixed(2)}%`;
  let edge = -99,
    row = 0;
  const marks = goals.map((g) => {
    const x = (Math.min(total, minute(g.at)) / total) * 100;
    row = x - edge < 7 ? (row + 1) % 3 : 0;
    edge = x;
    return `<span style="left:${x.toFixed(2)}%;--row:${row}">${g.score.join('–')}</span>`;
  });
  return `<div class="went">${title ? `<h3>${title}</h3>` : ''}<div class="wentstrip" role="img" aria-label="${esc(say)}" style="--home:${colors[0]};--away:${colors[1]}"><div class="wentmarks" aria-hidden="true">${marks.join('')}</div><div class="wentbar">${s.parts.map((p) => `<i class="${p.d > 0 ? 'home' : p.d < 0 ? 'away' : ''}" style="left:${pct(p.from)};width:${pct(p.to - p.from)}"></i>`).join('')}${goals.map((g) => `<u style="left:${pct(Math.min(total, minute(g.at)))}"></u>`).join('')}</div><div class="wentscale" aria-hidden="true">${Array.from(
    { length: total / 15 + 1 },
    (_, i) => i * 15,
  )
    .map((t) => `<span style="left:${pct(t)}">${t}'</span>`)
    .join('')}</div></div>
<p class="note">${esc(say.replace(/^./, (c) => c.toUpperCase()))}. Stoppage time is not counted.</p>
<ol class="wentgoals">${goals.map((g, i) => `<li><b>${g.at}'</b>${shirtSVG(names[g.side], 18)}<span>${esc(g.name)}${KIND[g.kind] ?? ''}<small>${esc(did(g, i, goals, names))}</small></span><strong>${g.score.join('–')}</strong></li>`).join('')}</ol></div>`;
}
/** Plain sentences about one finished game: comebacks and late winners. */
export function howItWent(m) {
  const goals = goalsOf(m),
    out = [];
  if (!goals?.length) return out;
  const total = m.extra || m.pens ? 120 : 90,
    win = m.homeScore > m.awayScore ? 0 : m.awayScore > m.homeScore ? 1 : null,
    names = [m.homeShort, m.awayShort],
    gap = (i) => Math.max(0, ...goals.map((g) => g.score[1 - i] - g.score[i]));
  if (win !== null) {
    const down = gap(win),
      decider = goals.filter((g) => g.side === win)[goals.filter((g) => g.side !== win).length],
      late = minute(decider.at);
    if (down) out.push(`${names[win]} came back from ${word(down)} goal${down === 1 ? '' : 's'} down.`);
    out.push(
      `${decider.name}${decider.kind === 'og' ? '’s own goal' : ''} ${decider.kind === 'og' ? 'decided it' : 'scored the goal that decided it'}, in minute ${decider.at}${late > 90 && total === 120 ? ' (extra time)' : ''}.`,
    );
  } else {
    const from = [0, 1].map(gap);
    [0, 1].forEach((i) => {
      if (from[i] > 1) out.push(`${names[i]} had been ${word(from[i])} goals down.`);
    });
    const last = goals.at(-1);
    if (minute(last.at) >= 85 && last.score[0] === last.score[1])
      out.push(`${last.name} made it level in minute ${last.at}.`);
  }
  return out;
}
