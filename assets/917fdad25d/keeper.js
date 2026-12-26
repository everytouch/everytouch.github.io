// The goalkeeper's own numbers. Used only for matches somebody brings themselves: the site's open games leave goalkeepers out.
// A shot on target is a goal or a save. An own goal is nobody's shot, so it is counted apart.
import { metres, shotSheet } from './draw.js';
import { METRES } from './measure.js';
import { esc } from './views.js';

const LONG = 32, // metres
  other = (s) => (s === 'home' ? 'away' : 'home'),
  on = (p, t) => p.spells.some(([a, b]) => t >= a && t <= b),
  // Some files give a goal kick the corner of the pitch as its place, which means the place is not known. A goal kick is taken from the goal area.
  nowhere = (a) => a.x === 0 && (a.y === 0 || a.y === 80),
  far = (a) => {
    const [x, y] = nowhere(a) ? [6, 40] : [a.x, a.y];
    return Math.hypot((a.x2 - x) * METRES[0], (a.y2 - y) * METRES[1]) >= LONG;
  };

/** Every goalkeeper of one side who played a minute or more. m: the match measured, data: the match unpacked. */
export function keepers(m, data, side) {
  return data.players
    .filter((p) => p.side === side && p.goalkeeper)
    .map((p) => {
      const shots = m.shots.filter((q) => q.side === other(side) && on(p, q.t)),
        target = shots.filter((q) => q.goal || q.ended === 'saved'),
        scored = target.filter((q) => q.goal).length,
        mine = data.actions.filter((a) => a.playerId === p.id),
        passes = mine.filter((a) => a.type === 'Pass' && a.x2 !== undefined),
        long = passes.filter(far),
        good = (l) => l.filter((a) => a.success).length;
      return {
        id: p.id,
        name: p.name,
        short: p.shortName,
        number: p.number,
        minutes: m.people.get(p.id).minutes,
        shots,
        faced: target.length,
        saves: target.length - scored,
        goals: scored,
        own: data.goals.filter((g) => g.ownGoal && g.side === other(side) && on(p, g.t)).length,
        xg: shots.reduce((t, q) => t + q.xg, 0),
        passes: passes.length,
        passed: good(passes),
        long: long.length,
        longed: good(long),
        out: mine.filter((a) => !nowhere(a) && (a.x > 18 || a.y < 18 || a.y > 62)).length,
      };
    })
    .filter((k) => k.minutes >= 1);
}
/** One goalkeeper over several matches. */
export function together(list) {
  const out = { ...list[0], shots: [], games: list.length };
  for (const k of ['minutes', 'faced', 'saves', 'goals', 'own', 'xg', 'passes', 'passed', 'long', 'longed', 'out'])
    out[k] = list.reduce((t, q) => t + q[k], 0);
  out.shots = list.flatMap((q) => q.shots);
  return out;
}

const share = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '–'),
  ROWS = [
    ['Shots on target faced', (k) => k.faced, 'Goals and saves.'],
    [
      'Saves',
      (k) => `${k.saves}${k.faced ? ` (${share(k.saves, k.faced)})` : ''}`,
      'Shots on target that did not go in.',
    ],
    [
      'Goals let in',
      (k) => `${k.goals}${k.own ? `, and ${k.own} own goal${k.own > 1 ? 's' : ''}` : ''}`,
      'Own goals are counted apart.',
    ],
    [
      'Expected goals faced',
      (k) => k.xg.toFixed(1),
      'What all the shots would usually bring, wide ones too. It looks at where a shot came from, not at where in the goal it went.',
    ],
    [
      'Passes',
      (k) => (k.passes ? `${k.passes}, ${share(k.passed, k.passes)} found a teammate` : '–'),
      'Goal kicks too.',
    ],
    [
      'Long passes',
      (k) => (k.long ? `${k.long}, ${share(k.longed, k.long)} found a teammate` : '–'),
      `Over ${LONG} metres.`,
    ],
    ['Touches outside the box', (k) => k.out, 'How often the goalkeeper came out to play.'],
  ];
/** What the numbers say, in one or two sentences. Few shots say little, and it says so. */
export function keeperSays(k) {
  const gap = k.xg - k.goals,
    out = [];
  if (!k.shots.length) return ['No shots came at this goal.'];
  if (Math.abs(gap) < 0.7)
    out.push(`They let in about as many as the shots would usually bring: ${k.goals} from ${k.xg.toFixed(1)}.`);
  else
    out.push(
      `The shots would usually bring ${k.xg.toFixed(1)} goals. ${k.goals ? `${k.goals} went in` : 'None went in'}, ${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'fewer' : 'more'}.`,
    );
  if (k.faced < 30)
    out.push(
      `${k.faced} shot${k.faced === 1 ? '' : 's'} on target ${k.faced === 1 ? 'is' : 'are'} too few to judge a goalkeeper by. Around 100 starts to.`,
    );
  return out;
}
/** The panel. tip(shot): the words for one circle. */
export function keeperPanel(k, { tip, title } = {}) {
  const at = k.shots.filter((q) => q.goal || q.ended === 'saved');
  return `<section class="panel keeper"><header><div><h2>${title ?? `<small>${k.number ?? ''}</small>${esc(k.short)}, goalkeeper`}</h2><p class="note">Shots on target, seen from behind the attack. A filled circle is a goal.</p></div></header><div class="keepergrid">${shotSheet(
    at.map((q) => ({
      ...q,
      tip:
        tip?.(q) ??
        `${Math.round(metres(q.x, q.y))} m, ${Math.round(q.xg * 100)}% chance${q.goal ? ', goal' : ', saved'}`,
    })),
    `Shots on target at ${k.short}`,
  )}<div><ul class="plainlist">${keeperSays(k)
    .map((s) => `<li>${s}</li>`)
    .join(
      '',
    )}</ul><table class="data keepertable"><tbody>${ROWS.map(([label, f, help]) => `<tr title="${esc(help)}"><th scope="row">${label}</th><td>${f(k)}</td></tr>`).join('')}</tbody></table></div></div></section>`;
}
/** Rows for the spreadsheet. */
export const keeperTable = (list) => [
  [
    'Goalkeeper',
    'Number',
    'Minutes',
    'Shots on target faced',
    'Saves',
    'Goals let in',
    'Own goals',
    'Expected goals faced',
    'Passes',
    'Passes completed',
    'Long passes',
    'Long passes completed',
    'Touches outside the box',
  ],
  ...list.map((k) => [
    k.name,
    k.number ?? null,
    Math.round(k.minutes),
    k.faced,
    k.saves,
    k.goals,
    k.own,
    Number(k.xg.toFixed(2)),
    k.passes,
    k.passed,
    k.long,
    k.longed,
    k.out,
  ]),
];
