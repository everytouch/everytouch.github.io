// The match report: one match measured, drawn and put into plain sentences, on pages that print well.
// brief() makes the HTML from an unpacked match. The page for open games and the match desk both use it.
import { measure } from './measure.js';
import { chanceSheet, laneSheet, metres, passSheet, shotSheet } from './draw.js';
import { kits, onPaper, readable } from './discs.js';
import { clubTag, day, esc, LONG } from './views.js';
import { whose } from './clubs.js';
import { REAL } from './danger.js';
import { keeperPanel, keeperTable, keepers } from './keeper.js';

const SIDES = ['home', 'away'],
  other = (s) => (s === 'home' ? 'away' : 'home'),
  percent = (v) => `${Math.round(v * 100)}%`,
  plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const ENDED = { saved: 'saved', blocked: 'blocked', missed: 'missed', post: 'hit the post' };
/** What a source leaves out, so that a gap never reads as a zero. */
const LACKS = {
  skillcorner: ['press', 'sets', 'target'], // no tackles, no saves, and corners are not marked
  dfl: [],
};
export const minuteIn = (match) => (t) => {
  const p = match.periods.findLast((q) => t >= q.start) ?? match.periods[0],
    base = [0, 45, 90, 105][p.n - 1],
    end = [45, 90, 105, 120][p.n - 1],
    now = base + Math.floor((t - p.start) / 60);
  return now >= end ? `${end}+${now - end + 1}` : String(now + 1);
};

/** The report's sentences. Each one is worked out from the numbers, and left out when the numbers say nothing. */
export function sentences(m, data, lacks = []) {
  const { team, match, shots } = m,
    name = { home: esc(match.homeShort), away: esc(match.awayShort) }, // the sentences go into the page as they are
    out = [],
    [H, A] = SIDES.map((s) => team[s]),
    gap = H.xg - A.xg,
    better = gap >= 0 ? 'home' : 'away',
    won = H.goals === A.goals ? null : H.goals > A.goals ? 'home' : 'away',
    n = (v) => v.toFixed(1);
  if (Math.abs(gap) < 0.35)
    out.push(`The chances were about even: ${n(H.xg)} expected goals for ${name.home}, ${n(A.xg)} for ${name.away}.`);
  else
    out.push(
      `${name[better]} had the better chances, ${n(team[better].xg)} expected goals to ${n(team[other(better)].xg)}${won === other(better) ? `, and still lost` : won === null ? ', but it ended level' : ''}.`,
    );
  for (const s of SIDES) {
    const over = team[s].goals - team[s].xg;
    if (over >= 1.4) out.push(`${name[s]} scored ${team[s].goals} from chances worth ${n(team[s].xg)}.`);
    if (over <= -1.4) out.push(`${name[s]} scored ${team[s].goals || 'none'} from chances worth ${n(team[s].xg)}.`);
  }
  // A spell of a few minutes has too few passes to say who had the upper hand.
  const enough = H.passes + A.passes >= 200;
  if (!enough)
    out.push(`Only ${plural(H.passes + A.passes, 'pass', 'passes')} in all, so take the shares below as a first look.`);
  if (enough && Math.abs(H.tilt - 0.5) > 0.12) {
    const s = H.tilt > 0.5 ? 'home' : 'away';
    out.push(
      `${name[s]} played in the other half: of all passes made in an attacking third, ${percent(team[s].tilt)} were theirs.`,
    );
  }
  for (const s of SIDES) {
    const e = team[s].entries,
      all = e.left + e.middle + e.right,
      [k, v] = Object.entries(e).sort((a, b) => b[1] - a[1])[0];
    if (all >= 20 && v / all >= 0.45)
      out.push(
        `${name[s]} went ${k === 'middle' ? 'through the middle' : `down the ${k}`}: ${percent(v / all)} of the times they got into the last third.`,
      );
  }
  if (enough && !lacks.includes('press') && H.ppda && A.ppda) {
    const s = H.ppda < A.ppda ? 'home' : 'away',
      o = other(s);
    if (team[o].ppda / team[s].ppda > 1.35)
      out.push(
        `${name[s]} pressed harder. They let ${name[o]} play ${n(team[s].ppda)} passes for each challenge up the pitch; ${name[o]} allowed ${n(team[o].ppda)}.`,
      );
  }
  if (!lacks.includes('sets')) {
    const from = shots.filter((s) => s.goal && ['corner', 'free kick'].includes(s.how)).length;
    if (from) out.push(`${plural(from, 'goal')} came within 15 seconds of a corner or free kick.`);
  }
  for (const s of SIDES)
    if (team[s].highShots >= 3)
      out.push(`${name[s]} won the ball high up the pitch and shot within 20 seconds ${team[s].highShots} times.`);
  const best = data.players
    .filter((p) => !p.goalkeeper)
    .map((p) => ({ p, v: m.people.get(p.id).danger }))
    .sort((a, b) => b.v - a.v)[0];
  if (best?.v >= 0.15)
    out.push(
      `${esc(best.p.shortName)} (${name[best.p.side]}) did most to move the ball towards goal: passes and runs worth ${best.v.toFixed(2)} goals.`,
    );
  return out;
}

const ROWS = [
  [
    'Expected goals',
    (t) => t.xg,
    2,
    'What the shots would usually bring, each counted by how often a shot like it goes in.',
  ],
  ['Shots', (t) => t.shots, 0, 'All shots, blocked ones too.'],
  ['Shots on target', (t) => t.target, 0, 'Goals and shots the goalkeeper had to save.', '', 'target'],
  ['Big chances', (t) => t.big, 0, 'Shots that go in at least 3 times in 10.'],
  [
    'Dangerous attacks',
    (t) => t.dangerous,
    0,
    `Attacks that got the ball to a place where at least ${Math.round(REAL * 100)} in 100 end in a goal.`,
  ],
  ['Possession', (t) => t.possession * 100, 0, 'Share of all passes in the match.', '%'],
  [
    'Passes completed',
    (t) => (t.passes ? (t.completed / t.passes) * 100 : 0),
    0,
    'Share of passes that reached a teammate.',
    '%',
  ],
  [
    'Share of last-third play',
    (t) => t.tilt * 100,
    0,
    'Of all passes made in either team’s attacking third, how many were theirs.',
    '%',
  ],
  ['Times into the box', (t) => t.boxed, 0, 'How often a pass or run took the ball into the penalty area.'],
  [
    'Passes allowed per challenge',
    (t) => t.ppda,
    1,
    'Passes the other team played in their own 60% of the pitch, for each tackle, interception or foul there. Lower means harder pressing.',
    '',
    'press',
    true,
  ],
  ['Balls won high', (t) => t.high, 0, 'Won in open play within 35 meters of the other goal line.'],
  ['Quick breaks', (t) => t.breaks, 0, 'Won in their own half and dangerous within 15 seconds.'],
  ['Corners', (t) => t.corners, 0, 'Corner kicks taken.', '', 'sets'],
  [
    'Set-piece expected goals',
    (t) => t.setXG,
    2,
    'From shots within 15 seconds of a corner or free kick, and direct free kicks. No penalties.',
    '',
    'sets',
  ],
  ['Longest spell of passes', (t) => t.longest, 0, 'Most completed passes in a row.'],
];
const COLUMNS = [
  ['Min', (p) => p.minutes, 0, 'Minutes played'],
  ['Touches', (p) => p.touches, 0, 'Separate spells on the ball'],
  ['Passes', (p) => p.passes, 0, 'Completed passes'],
  [
    'Pass %',
    (p) => (p.passes_attempted ? (p.passes / p.passes_attempted) * 100 : null),
    0,
    'Share of passes completed',
  ],
  ['Into box', (p) => p.passes_into_box, 0, 'Completed passes into the penalty area'],
  ['xA', (p) => p.xa, 2, 'Expected goals of the shots their passes led to'],
  ['Shots', (p) => p.shots, 0, 'All shots'],
  ['xG', (p) => p.xg, 2, 'Expected goals of their shots'],
  ['Danger', (p) => p.danger, 2, 'How much more likely a goal was after their passes and runs, in goals'],
  ['Beat a man', (p) => p.dribbles, 0, 'Dribbles that worked'],
  ['Duels won', (p) => p.tackles_won, 0, 'Times they stopped the player with the ball'],
  ['Cut out', (p) => p.interceptions, 0, 'Interceptions'],
  ['km', (p) => p.distance, 1, 'Distance covered'],
  ['Sprints', (p) => p.sprints, 0, 'Times over 25 km/h'],
  ['Top km/h', (p) => p.top_speed, 1, 'Fastest second'],
];
/** The players' numbers as rows, for the table and for the spreadsheet. */
export function playerRows(m, data, running) {
  const has = new Set(data.stats.map((s) => s.key)),
    keyOf = {
      Touches: 'touches',
      'Into box': 'passes_into_box',
      'Beat a man': 'dribbles',
      'Duels won': 'tackles_won',
      'Cut out': 'interceptions',
      km: 'distance',
      Sprints: 'sprints',
      'Top km/h': 'top_speed',
    },
    cols = COLUMNS.filter(([label]) => !keyOf[label] || has.has(keyOf[label])),
    rows = Object.fromEntries(
      SIDES.map((s) => [
        s,
        data.players
          .filter((p) => p.side === s && !p.goalkeeper && m.people.get(p.id).minutes >= 1)
          .map((p) => {
            const q = { ...m.people.get(p.id), ...running?.(p.id) };
            return { p, values: cols.map(([, f]) => f(q) ?? null) };
          })
          .sort((a, b) => b.values[0] - a.values[0] || b.values[1] - a.values[1]),
      ]),
    );
  return { cols, rows };
}

/** The whole report. running(id): distance, sprints and top speed, when every player was tracked. */
export function brief(
  data,
  danger,
  model,
  { running, credit = '', head = '', wide = 640, watch, goalkeepers = false } = {},
) {
  const m = measure(data, danger, model),
    { match, team, shots } = m,
    lacks = LACKS[match.source] ?? match.lacks ?? [],
    name = { home: match.homeShort, away: match.awayShort },
    shirts = kits(name.home, name.away),
    tint = readable(shirts),
    ink = onPaper(shirts, ['#0b6b45', '#b8352a']), // for the printed page
    minute = minuteIn(match),
    who = new Map(data.players.map((p) => [p.id, p])),
    show = (v, d, unit = '') =>
      v === null || v === undefined ? '–' : `${v.toFixed(d).replace(/^-(?=0\.?0*$)/, '')}${unit}`,
    pair = (f) => SIDES.map((s) => `<figure class="${s}">${f(s)}</figure>`).join(''),
    said = sentences(m, data, lacks);
  const rows = ROWS.filter((r) => !lacks.includes(r[5]))
    .map(([label, f, d, help, unit = '', , low]) => {
      const [a, b] = SIDES.map((s) => f(team[s])),
        sum = (a ?? 0) + (b ?? 0),
        lead = a === b || a === null || b === null ? '' : a > b !== Boolean(low) ? 'home' : 'away';
      return `<tr title="${esc(help)}"><td${lead === 'home' ? ' class="ahead"' : ''}>${show(a, d, unit)}</td><th scope="row">${label}<i class="tug${sum ? '' : ' none'}" style="--a:${sum ? ((a / sum) * 100).toFixed(0) : 50}%"></i></th><td${lead === 'away' ? ' class="ahead"' : ''}>${show(b, d, unit)}</td></tr>`;
    })
    .join('');
  const tipOf = (s) =>
      `${minute(s.t)}' ${who.get(s.playerId).shortName}${s.header ? ', header' : ''}, ${Math.round(metres(s.x, s.y))} m, ${percent(s.xg)} chance${s.goal ? ', goal' : ''}`,
    mine = (s) => shots.filter((q) => q.side === s),
    nets = Object.fromEntries(SIDES.map((s) => [s, m.network(s)])),
    { cols, rows: lines } = playerRows(m, data, running);
  const table = (s) => {
    const list = lines[s],
      best = cols.map((_, i) => Math.max(...lines.home.concat(lines.away).map((r) => r.values[i] ?? -1)));
    return `<div class="scroller" tabindex="0" role="region" aria-label="${esc(whose(name[s]))} players"><table class="data briefplayers ${s}"><thead><tr><th scope="col">${clubTag(esc(name[s]), 18)}</th>${cols.map(([label, , , help]) => `<th scope="col" title="${esc(help)}">${label}</th>`).join('')}</tr></thead><tbody>${list
      .map(
        ({ p, values }) =>
          `<tr><th scope="row"><small>${p.number ?? ''}</small>${esc(p.shortName)}</th>${values.map((v, i) => `<td${i && v && v === best[i] ? ' class="top"' : ''}>${show(v, cols[i][2]).replace(/^-/, '−')}</td>`).join('')}</tr>`,
      )
      .join('')}</tbody></table></div>`;
  };
  const top = [...shots]
      .sort((a, b) => b.xg - a.xg)
      .slice(0, 6)
      .sort((a, b) => a.t - b.t),
    chance = (s) => {
      const what = `<b>${minute(s.t)}'</b><i class="${s.side}"></i><span>${esc(who.get(s.playerId).shortName)} <small>${s.goal ? 'goal' : (ENDED[s.ended] ?? 'no goal')}, ${Math.round(metres(s.x, s.y))}\u00a0m${s.how === 'penalty' ? ', penalty' : s.header ? ', header' : ''}</small></span><em>${percent(s.xg)}</em>`;
      return `<li>${watch ? `<a href="${watch(s.t)}">${what}</a>` : `<div>${what}</div>`}</li>`;
    };
  const until = (s) => {
    const u = nets[s].until;
    return u >= match.duration - 1
      ? 'the whole match'
      : `the first ${Math.round(u / 60)} minutes, until the line-up changed`;
  };
  // Goalkeepers get a report of their own in a match somebody brings, when it says how the shots ended.
  const guards = goalkeepers && !lacks.includes('target') ? SIDES.flatMap((s) => keepers(m, data, s)) : [];
  const html = `<article class="brief" style="--home-lit:${tint[0]};--away-lit:${tint[1]};--home-paper:${ink[0]};--away-paper:${ink[1]}">
<header class="briefhead">${head}<h1><span>${clubTag(esc(name.home), 28)}</span><b>${match.homeScore} – ${match.awayScore}</b><span>${clubTag(esc(name.away), 28)}</span></h1><p>${[match.competition, match.date && day(match.date, LONG), match.stadium].filter(Boolean).map(esc).join(', ')}</p></header>
<div class="briefgrid">
<section class="panel briefsays span2"><header><h2>In short</h2></header><ul>${said.map((s) => `<li>${s}</li>`).join('')}</ul></section>
<section class="panel"><header><h2>Side by side</h2></header><table class="data sidebyside"><thead><tr><th scope="col">${esc(name.home)}</th><th scope="col"><span class="hidden">What was counted</span></th><th scope="col">${esc(name.away)}</th></tr></thead><tbody>${rows}</tbody></table></section>
<div class="stackup"><section class="panel"><header><div><h2>Chances through the match</h2><p class="note">Every shot adds what it was worth. A dot is a goal${data.goals.some((g) => g.ownGoal) ? ', a hollow one an own goal' : ''}.</p></div>${`<p class="who2"><span class="home">${esc(name.home)} ${team.home.xg.toFixed(2)}</span><span class="away">${esc(name.away)} ${team.away.xg.toFixed(2)}</span></p>`}</header>${chanceSheet(shots, data.goals, match, [name.home, name.away], wide)}</section>
<section class="panel"><header><div><h2>Shots</h2><p class="note">Seen from above, attacking upwards. A bigger circle is a better chance, a filled one is a goal.</p></div></header><div class="pairs2">${pair(
    (s) =>
      `${shotSheet(
        mine(s).map((q) => ({ ...q, tip: tipOf(q) })),
        `${whose(name[s])} ${plural(mine(s).length, 'shot')}`,
      )}<figcaption><b>${esc(name[s])}</b> ${plural(team[s].shots, 'shot')}, ${team[s].shots ? `${percent(team[s].xg / team[s].shots)} chance each on average` : 'none'}</figcaption>`,
  )}</div></section></div>
${top.length ? `<section class="panel"><header><div><h2>Best chances</h2><p class="note">How often a shot like it goes in${watch ? '. Press one to see it' : ''}.</p></div></header><ol class="bestlist">${top.map(chance).join('')}</ol></section>` : ''}
<section class="panel"><header><div><h2>Ways into the last third</h2><p class="note">How often each team took the ball over the line, by side. Attacking upwards.</p></div></header><div class="pairs2">${pair(
    (s) => {
      const e = team[s].entries,
        w = team[s].entryDanger,
        all = e.left + e.middle + e.right,
        worst = Object.entries(w).sort((a, b) => b[1] - a[1])[0];
      return `${laneSheet(e, `${name[s]}: left ${e.left}, middle ${e.middle}, right ${e.right}`)}<figcaption><b>${esc(name[s])}</b> ${plural(all, 'time')}${all >= 10 && worst[1] > 0 ? `. Most danger came ${worst[0] === 'middle' ? 'through the middle' : `from the ${worst[0]}`}` : ''}</figcaption>`;
    },
  )}</div></section>
<section class="panel span2"><header><div><h2>Who passed to whom</h2><p class="note">Each circle sits where that player passed and received on average, moved a little where two would overlap. Thicker lines mean more passes. Attacking to the right.</p></div></header><div class="pairs2 onecol">${pair((s) => `${passSheet(nets[s], `${whose(name[s])} passing`)}<figcaption><b>${esc(name[s])}</b> ${until(s)}${nets[s].pairs[0] ? `. Most passes: ${nets[s].pairs[0].ids.map((i) => esc(who.get(i).shortName)).join(' and ')}, ${nets[s].pairs[0].n}` : ''}</figcaption>`)}</div></section>
<section class="panel span2 briefsheet"><header><div><h2>Every player</h2><p class="note">The highest number in each column is bold. Point at a heading to see what it means.</p></div></header>${SIDES.map(table).join('')}</section>
${guards.map((k) => keeperPanel(k, { tip: tipOf })).join('')}
<section class="panel span2 facts briefnotes"><header><h2>How it was counted</h2></header><dl>${ROWS.filter(
    (r) => !lacks.includes(r[5]),
  )
    .map(([label, , , help]) => `<div><dt>${label}</dt><dd>${help}</dd></div>`)
    .join(
      '',
    )}</dl><p>${m.xgIs === 'theirs' ? 'Expected goals come from the source.' : 'Expected goals come from our own model, tested on games it had not seen. <a href="/about/#accuracy">How accurate it is</a>.'}${lacks.length ? ' This source does not record tackles, saves or corners, so those rows are left out.' : ''} ${credit}</p></section>
</div></article>`;
  return { html, m, cols, lines, guards };
}

/** The report's numbers for a spreadsheet: the teams, then every player. */
export function briefTable({ m, cols, lines, guards = [] }) {
  const { match, team } = m,
    lacks = LACKS[match.source] ?? match.lacks ?? [];
  return [
    [
      `${match.homeShort} ${match.homeScore}-${match.awayScore} ${match.awayShort}`,
      match.competition ?? '',
      match.date ?? '',
    ],
    [],
    ['Team numbers', match.homeShort, match.awayShort, 'What it is'],
    ...ROWS.filter((r) => !lacks.includes(r[5])).map(([label, f, d, help]) => [
      label,
      ...SIDES.map((s) => (f(team[s]) === null ? null : Number(f(team[s]).toFixed(d)))),
      help,
    ]),
    [],
    ['Player', 'Team', 'Number', ...cols.map(([label]) => label)],
    ...SIDES.flatMap((s) =>
      lines[s].map(({ p, values }) => [
        p.name,
        s === 'home' ? match.homeShort : match.awayShort,
        p.number ?? null,
        ...values.map((v, i) => (v === null ? null : Number(v.toFixed(cols[i][2])))),
      ]),
    ),
    ...(guards.length ? [[], ...keeperTable(guards)] : []),
  ];
}
