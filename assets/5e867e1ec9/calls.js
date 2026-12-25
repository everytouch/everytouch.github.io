// The words and lists of a playbook page, as HTML text. The page builder and the browser both use them.
import { whose } from './clubs.js';
import { esc } from './views.js';
import { nameOf, shooter, tries } from './chalk.js';
const often = (n) => (n === 1 ? 'once' : `${n} times`);
export const VERDICT = { worked: 'Worked', failed: 'Did not work', usual: 'About usual', few: 'Too few to judge' };
/** The biggest gap between how often it worked and how often it usually does comes first. */
const byGain = (a, b) => Math.abs(b.hits - b.n * b.usual) - Math.abs(a.hits - a.n * a.usual);
const pct = (v) => `${Math.round(v * 100)}%`,
  POST = {
    CF: 'center forward',
    LF: 'left forward',
    RF: 'right forward',
    LW: 'left winger',
    RW: 'right winger',
    AM: 'attacking midfielder',
    LM: 'left midfielder',
    RM: 'right midfielder',
    DM: 'holding midfielder',
    LDM: 'left holding midfielder',
    RDM: 'right holding midfielder',
    LB: 'left back',
    RB: 'right back',
    LWB: 'left wing back',
    RWB: 'right wing back',
    CB: 'center back',
    LCB: 'left center back',
    RCB: 'right center back',
    GK: 'goalkeeper',
  };
const DID = {
  shot: ['led to a shot', 'led to a shot'],
  got: ['got the ball', 'got the ball'],
  won: ['won it back', 'won it back'],
};
/** One team's kinds of play, best first inside each verdict. */
export function callList(rows, chosen) {
  const groups = ['worked', 'failed', 'usual', 'few']
    .map((v) => [v, rows.filter((r) => r.n && r.verdict === v).sort(byGain)])
    .filter(([, l]) => l.length);
  return groups
    .map(
      ([v, list]) =>
        `<section><h3>${VERDICT[v]}</h3>${list.map((r) => `<button type="button" data-call="${r.key}"${r.key === chosen ? ' aria-current="true"' : ''}><b>${r.name}</b><span>${r.hits} of ${r.n}</span></button>`).join('')}</section>`,
    )
    .join('');
}
export const firstCall = (rows) => {
  for (const v of ['worked', 'failed', 'usual', 'few']) {
    const list = rows.filter((r) => r.n && r.verdict === v).sort(byGain);
    if (list.length) return list[0].key;
  }
  return rows[0].key;
};
/** What happened, in one or two sentences that only use the counts. */
export function callText(r, team) {
  const [did] = DID[r.kind],
    share = r.hits / r.n,
    thing = r.group === 'Winning it back' && r.kind === 'won' ? 'presses' : 'tries',
    times = share / r.usual;
  const size =
    r.verdict === 'few'
      ? 'That is too few to say anything.'
      : `The usual share is ${pct(r.usual)}${{ worked: ', so this went better than normal', failed: ', so this went worse than normal', usual: Math.abs(times - 1) < 0.15 ? ', so this was normal' : ', close enough to be chance' }[r.verdict]}.`;
  const more =
      r.used === null
        ? ''
        : !r.used
          ? ' The pass never came.'
          : ` The pass came ${often(r.used)} and ${r.got ? `reached the runner${r.got < r.used ? ` ${often(r.got)}` : r.used > 1 ? ' every time' : ''}` : 'never reached the runner'}.`,
    goals = r.goals ? ` ${r.goals === 1 ? 'One' : r.goals} came in the 10 seconds before a goal.` : '';
  return `${r.hits} of ${whose(team)} ${r.n} ${thing} ${did}${r.kind === 'shot' ? ' within 10 seconds' : ''} (${pct(share)}). ${size}${more}${goals}`;
}
/** How to copy it: the middle values of the ones that worked. `all` holds the same numbers from every match, for when this match has under three. */
export function callSteps(r, all) {
  const own = r.recipe?.n >= 3,
    s = own ? r.recipe : all;
  if (!s) return '';
  if (s.lane === undefined) {
    const side = s.left >= s.n / 2 ? ', mostly from the left' : s.right >= s.n / 2 ? ', mostly from the right' : '';
    return `<h3>How to repeat it</h3><p>The ${s.n} that led to a shot typically started ${s.goal}\u00a0m from goal${side}.</p>`;
  }
  const often = ([what, k], text) => (k >= s.n / 3 ? text(what) : ''),
    rows = [
      [
        'Where to start',
        `About ${Math.round(s.goal)}\u00a0m from goal${often(s.lane, (w) => `, most often ${w === 'middle' ? 'in the middle' : w.includes('half') ? `in the ${w}` : `on the ${w}`}`)}${s.line === null ? '' : s.line > 1 ? `, ${Math.round(s.line)}\u00a0m in front of the last defender` : s.line < -1 ? `, ${Math.round(-s.line)}\u00a0m beyond the last defender` : ', level with the last defender'}.`,
      ],
      own && s.position[1] >= s.n / 3
        ? ['Who goes', `Most often the ${POST[s.position[0]] ?? s.position[0]} (${s.position[1]} of ${s.n}).`]
        : null,
      s.wait > 0.2 ? ['When to go', `${s.wait.toFixed(1)} seconds before the player on the ball lets go of it.`] : null,
      ['The run', `${Math.round(s.length)}\u00a0m at ${Math.round(s.speed)}\u00a0km/h.`],
      ['Room at the end', `${s.room.toFixed(1)}\u00a0m from the nearest defender.`],
    ].filter(Boolean);
  return `<h3>How to repeat it</h3><dl>${rows.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="note">${own ? `Medians of the ${s.n} that worked in this match.` : `This match has too few, so these are the medians of all ${s.n} that worked in 20 matches.`}</p>`;
}
const KEY = {
  Runs: 'Each dashed arrow is one run.',
  'Movement to get the ball': 'Each dashed arrow is one run.',
  Passes: 'Each arrow is one pass.',
  'On the ball': 'Each arrow is one try.',
  'Winning it back': 'Each dot is one try.',
  'Set pieces': 'Each arrow is one corner.',
};
export function callDetail(size, r, team, all, lines = r.lines) {
  const pic = lines
    ? `<figure>${tries(size, lines, r.kind, r.group)}<figcaption>${KEY[r.group]} Yellow ${DID[r.kind][1]}${r.kind === 'shot' ? ', white reached a teammate' : ''}, faint did not come off.</figcaption></figure>`
    : '';
  return `${pic}<div class="calltext"><h2>${r.name}</h2><p class="note">${r.what}</p><p>${callText(r, team)}</p>${callSteps(r, all)}</div>`;
}
export const playList = (plays, chosen) =>
  plays
    .map(
      (p, i) =>
        `<button type="button" data-play="${i}"${i === chosen ? ' aria-current="true"' : ''}><b>${esc(nameOf(p))}</b><span>${p.minute}'</span><small>${esc(shooter(p))}${p.goal ? ', goal' : ''}</small></button>`,
    )
    .join('');
