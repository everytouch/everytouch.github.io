// The goalkeeper report: what an average professional would let in, and everything the report says. No page code here, so the tests and the builder use it too.
// Places are in metres, as somebody facing the goal sees them: x from the goal line, y from the middle of the pitch (right is plus), gx across the goal from its middle, gz up from the grass.
export const POST = 3.66,
  BAR = 2.44;

/** Which of the nine parts of the goal a ball went to: column 0 to 2 from the left, row 0 to 2 from the ground. */
export const part = (s) => ({
  col: Math.min(2, Math.max(0, Math.floor(((s.gx + POST) / (2 * POST)) * 3))),
  row: Math.min(2, Math.max(0, Math.floor((s.gz / BAR) * 3))),
});

export const FEATURES = [
  'base',
  'distance',
  'distance, on a curve',
  'view of the goal',
  'header',
  'free kick',
  'middle, waist high',
  'middle, high',
  'to a side, low',
  'to a side, waist high',
  'to a side, high',
  'near side',
  'to a side from far',
];
/** What the model looks at in one shot on target. */
export function features(s) {
  const x = Math.max(0.5, s.x),
    d = Math.max(5, Math.hypot(x, s.y)), // nearer than that, the distance no longer matters
    view = Math.atan2(2 * POST * x, x * x + s.y * s.y - POST * POST),
    { col, row } = part(s),
    side = col !== 1;
  return [
    1,
    d / 10,
    Math.log(d),
    view < 0 ? view + Math.PI : view,
    s.header ? 1 : 0,
    s.how === 'freekick' ? 1 : 0,
    !side && row === 1 ? 1 : 0,
    !side && row === 2 ? 1 : 0,
    side && row === 0 ? 1 : 0,
    side && row === 1 ? 1 : 0,
    side && row === 2 ? 1 : 0,
    side ? (Math.sign(col - 1) * Math.max(-15, Math.min(15, s.y))) / 10 : 0,
    side ? d / 10 : 0,
  ];
}
/** The chance that an average professional lets this shot in. */
export function chance(model, s) {
  if (s.how === 'penalty') return model.penalty.in;
  const z = features(s).reduce((n, v, i) => n + v * model.weights[i], 0);
  return 1 / (1 + Math.exp(-z));
}

// ---------- What can be logged ----------
/** Each moment: what it was, how it came, how it ended. The keys are stored, the words are shown. */
export const WHAT = {
  shot: {
    label: 'Shot on target',
    hows: [
      ['foot', 'Foot'],
      ['header', 'Header'],
      ['freekick', 'Free kick'],
      ['penalty', 'Penalty'],
    ],
    ends: [
      ['goal', 'Goal'],
      ['held', 'Held'],
      ['pushed', 'Pushed away'],
      ['loose', 'Saved, but loose in front'],
    ],
  },
  cross: {
    label: 'Cross or corner',
    hows: [],
    ends: [
      ['caught', 'Caught'],
      ['punched', 'Punched'],
      ['missed', 'Came for it and missed'],
      ['stayed', 'Stayed on the line'],
    ],
  },
  kick: {
    label: 'Kick or throw',
    hows: [
      ['goalkick', 'Goal kick'],
      ['hands', 'Kicked from the hands'],
      ['foot', 'Pass from the ground'],
      ['throw', 'Throw'],
    ],
    ends: [
      ['found', 'Found a teammate'],
      ['lost', 'Lost'],
    ],
  },
  off: {
    label: 'Off the line',
    hows: [
      ['alone', 'One on one'],
      ['behind', 'Ball behind the defense'],
      ['high', 'High ball'],
    ],
    ends: [
      ['won', 'Won it'],
      ['beaten', 'Beaten to it'],
    ],
  },
};
export const LENGTH = 105,
  WIDTH = 68;
const within = (v, lo, hi) =>
    Number.isFinite(Number(v)) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, Number(v))) : null,
  one = (n) => Math.round(n * 10) / 10,
  two = (n) => Math.round(n * 100) / 100;
/** One moment with only the fields it may have, or null when something it needs is missing. Everything from a file or the browser's store goes through this. */
export function readMoment(m) {
  const kind = Object.hasOwn(WHAT, m?.what) ? WHAT[m.what] : null;
  if (!kind || !kind.ends.some(([k]) => k === m.end)) return null;
  const out = { what: m.what, end: m.end, minute: Math.round(within(m.minute, 1, 130) ?? 1) },
    x = within(m.x, 0, LENGTH),
    y = within(m.y, -WIDTH / 2, WIDTH / 2);
  if (kind.hows.length) out.how = kind.hows.some(([k]) => k === m.how) ? m.how : kind.hows[0][0];
  if (out.how === 'penalty') Object.assign(out, { x: 11, y: 0 });
  else if (out.how === 'goalkick') Object.assign(out, { x: 5.5, y: 0 });
  else if (x !== null && y !== null) Object.assign(out, { x: one(x), y: one(y) });
  else if (m.what === 'shot' || m.what === 'kick') return null;
  if (m.what === 'shot') {
    const gx = within(m.gx, -POST, POST),
      gz = within(m.gz, 0, BAR);
    if (gx === null || gz === null) return null;
    Object.assign(out, { gx: two(gx), gz: two(gz) });
  }
  if (m.what === 'kick') {
    const x2 = within(m.x2, 0, LENGTH),
      y2 = within(m.y2, -WIDTH / 2, WIDTH / 2);
    if (x2 === null || y2 === null) return null;
    Object.assign(out, { x2: one(x2), y2: one(y2) });
  }
  const film = within(m.film, 0, 1e5);
  if (film !== null) out.film = one(film);
  return out;
}
const words = (v, most) =>
  String(v ?? '')
    .replace(/[\p{Cc}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
/** A game with clean words and only moments that can be read, in order. */
export const readGame = (g) => ({
  id: String(g.id),
  keeper: words(g.keeper, 40),
  against: words(g.against, 40) || 'Another team',
  date: /^\d{4}-\d\d-\d\d$/.test(g.date) && !Number.isNaN(Date.parse(g.date)) ? g.date : '',
  half: within(g.half, 10, 60) ?? 45,
  kick: Object.fromEntries(
    [1, 2].filter((n) => within(g.kick?.[n], 0, 1e5) !== null).map((n) => [n, Number(g.kick[n])]),
  ),
  moments: (Array.isArray(g.moments) ? g.moments : [])
    .map(readMoment)
    .filter(Boolean)
    .sort((a, b) => a.minute - b.minute),
});

// ---------- The report ----------
export const saved = (m) => m.end !== 'goal',
  far = (m) => Math.hypot(m.x, m.y),
  /** How long a kick was. A goal kick counts from the middle of the goal area. */
  long = (m) => Math.hypot(m.x2 - m.x, m.y2 - m.y);
const BANDS = [
    ['Under 11\u00a0m', 0, 11],
    ['11 to 18\u00a0m', 11, 18],
    ['Over 18\u00a0m', 18, 999],
  ],
  LENGTHS = [
    ['short', 'under 25\u00a0m', 0, 25],
    ['middle', '25 to 45\u00a0m', 25, 45],
    ['long', 'over 45\u00a0m', 45, 999],
  ],
  KICKS = [
    ['goalkick', 'Goal kicks', null], // the source of the professionals' numbers does not say how a goal kick ended
    ['hands', 'Kicked from the hands', 'foot'],
    ['foot', 'Passes from the ground', 'foot'],
    ['throw', 'Throws', 'throw'],
  ],
  SIDES = ['to the goalkeeper’s right', 'in the middle', 'to the goalkeeper’s left'], // as somebody facing the goal sees it, from the left
  ROWS = ['Low', 'Waist high', 'High'],
  total = (l, f) => l.reduce((n, x) => n + f(x), 0);
/** Shots together: how many, how many saved, what professionals would let in, and how far luck alone moves that. */
function sum(shots, model) {
  const p = shots.map((s) => chance(model, s)),
    goals = shots.filter((s) => !saved(s)).length;
  return {
    n: shots.length,
    goals,
    saves: shots.length - goals,
    usual: total(p, (v) => v),
    luck: Math.sqrt(total(p, (v) => v * (1 - v))),
  };
}
export function report(games, model) {
  const all = games.flatMap((g) => g.moments),
    of = (what) => all.filter((m) => m.what === what),
    shots = of('shot'),
    kicks = of('kick'),
    count = (l) => (k) => l.filter((m) => m.end === k).length,
    crosses = of('cross'),
    offs = of('off');
  return {
    ...sum(shots, model),
    shots,
    kicks,
    ends: Object.fromEntries(WHAT.shot.ends.map(([k]) => [k, count(shots)(k)])),
    penalties: sum(
      shots.filter((s) => s.how === 'penalty'),
      model,
    ),
    // From the top row down, each from the left, as the goal is seen.
    parts: [2, 1, 0].flatMap((row) =>
      [0, 1, 2].map((col) => ({
        row,
        col,
        name: `${ROWS[row]}, ${SIDES[col]}`,
        ...sum(
          shots.filter((s) => part(s).row === row && part(s).col === col),
          model,
        ),
      })),
    ),
    bands: BANDS.map(([name, lo, hi]) => ({
      name,
      ...sum(
        shots.filter((s) => s.how !== 'penalty' && far(s) >= lo && far(s) < hi),
        model,
      ),
    })),
    kinds: KICKS.map(([how, name, like]) => {
      const mine = kicks.filter((k) => k.how === how),
        known = like
          ? mine.map(
              (k) => model.kicks[`${like} ${LENGTHS.find(([, , lo, hi]) => long(k) >= lo && long(k) < hi)[0]}`].found,
            )
          : [];
      return {
        name,
        n: mine.length,
        found: mine.filter((k) => k.end === 'found').length,
        // What professionals reach with kicks of the same lengths.
        usual: known.length ? total(known, (v) => v) / known.length : null,
        metres: mine.length ? total(mine, long) / mine.length : null,
      };
    }).filter((k) => k.n),
    crosses: { n: crosses.length, ends: WHAT.cross.ends.map(([k, w]) => [w, count(crosses)(k)]) },
    offs: {
      n: offs.length,
      won: count(offs)('won'),
      kinds: WHAT.off.hows
        .map(([k, w]) => {
          const l = offs.filter((m) => m.how === k);
          return { name: w, n: l.length, won: l.filter((m) => m.end === 'won').length };
        })
        .filter((k) => k.n),
    },
    games: games.map((g) => ({
      game: g,
      ...sum(
        g.moments.filter((m) => m.what === 'shot'),
        model,
      ),
    })),
  };
}

export const ENOUGH = 100, // shots on target before a goalkeeper's record starts to say something
  SOME = 8; // shots in one part of the goal before it is worth a sentence
const of = (a, b) => `${Math.round((a / b) * 100)}%`,
  few = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
/** What the numbers say, in a few sentences. It says when they are too few to say anything. who: the goalkeeper's name or number, or nothing. */
export function says(r, who) {
  const name = who || 'The goalkeeper',
    out = [];
  if (!r.n && !r.kicks.length && !r.crosses.n && !r.offs.n) return ['Nothing is logged yet.'];
  if (r.n) {
    out.push(`${name} faced ${few(r.n, 'shot')} on target and saved ${r.saves} (${of(r.saves, r.n)}).`);
    const gap = r.usual - r.goals,
      size = r.luck ? Math.abs(gap) / r.luck : 0,
      against = `An average professional would let in about ${r.usual.toFixed(1)} of these. Here ${r.goals === 0 ? 'none' : r.goals} went in`;
    out.push(
      size < 1 || Math.abs(gap) < 0.5
        ? `${against}, which is about the same.`
        : size < 2
          ? `${against}, ${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'fewer' : 'more'}. Luck alone can make a gap of that size.`
          : `${against}, ${Math.abs(gap).toFixed(1)} ${gap > 0 ? 'fewer' : 'more'}. That is more than luck usually makes.`,
    );
    if (r.n < ENOUGH)
      out.push(
        `${few(r.n, 'shot')} ${r.n === 1 ? 'is' : 'are'} ${r.n < 30 ? 'too few' : 'still few'} to judge a goalkeeper by. Around ${ENOUGH} starts to say something.`,
      );
    // The one part of the goal with the clearest gap, and only when there is enough of it.
    const worst = r.parts
      .filter((p) => p.n >= SOME && p.luck && (p.goals - p.usual) / p.luck > 1)
      .sort((a, b) => (b.goals - b.usual) / b.luck - (a.goals - a.usual) / a.luck)[0];
    if (worst)
      out.push(
        `${worst.name}: ${worst.goals} of ${worst.n} went in, where a professional would let in about ${worst.usual.toFixed(1)}. That is the place to work on first.`,
      );
    if (r.saves >= SOME)
      out.push(
        `${of(r.ends.held, r.saves)} of the saves were held. ${r.ends.loose ? `${few(r.ends.loose, 'save')} left the ball loose in front of the goal.` : 'None left the ball loose in front of the goal.'}`,
      );
  }
  const best = r.kinds.filter((k) => k.n >= SOME && k.usual !== null).sort((a, b) => b.n - a.n)[0];
  if (best)
    out.push(
      `${best.name}: ${best.found} of ${best.n} found a teammate (${of(best.found, best.n)}). Professionals reach ${Math.round(best.usual * 100)}% with the same lengths.`,
    );
  const came = r.crosses.n - (r.crosses.ends.at(-1)?.[1] ?? 0);
  if (came >= 5)
    out.push(
      `Came for ${came} of ${few(r.crosses.n, 'cross').replace(/crosss$/, 'crosses')} and got ${came - r.crosses.ends[2][1]}.`,
    );
  return out;
}

// ---------- The spreadsheet, which can be opened again ----------
export const HEAD = [
  'Game',
  'Goalkeeper',
  'Against',
  'Date',
  'Minutes a half',
  'Minute',
  'What',
  'How',
  'Result',
  'Meters from the goal line',
  'Meters across',
  'In the goal, across',
  'In the goal, height',
  'Landed, meters from the goal line',
  'Landed, meters across',
  'Professionals let in',
];
const label = (list, key) => list.find(([k]) => k === key)?.[1] ?? null,
  key = (list, word) =>
    list.find(
      ([, w]) =>
        w.toLowerCase() ===
        String(word ?? '')
          .trim()
          .toLowerCase(),
    )?.[0];
export const toTable = (games, model) => [
  HEAD,
  ...games.flatMap((g) => {
    const start = [g.id, g.keeper, g.against, g.date, g.half];
    if (!g.moments.length) return [[...start, ...new Array(HEAD.length - start.length).fill(null)]];
    return g.moments.map((m) => [
      ...start,
      m.minute,
      WHAT[m.what].label,
      label(WHAT[m.what].hows, m.how),
      label(WHAT[m.what].ends, m.end),
      m.x ?? null,
      m.y ?? null,
      m.gx ?? null,
      m.gz ?? null,
      m.x2 ?? null,
      m.y2 ?? null,
      m.what === 'shot' ? two(chance(model, m)) : null,
    ]);
  }),
];
/** What to keep when games from a file meet the ones already here. The same game with other moments is kept next to it, never over it. */
export function toKeep(opened, kept, newId) {
  const here = new Map(kept.map((g) => [g.id, g])),
    // The film's times are not in the file, so they do not count as a difference.
    same = (g) => JSON.stringify({ ...g, id: 0, kick: 0, moments: g.moments.map(({ film, ...m }) => m) });
  return opened
    .filter((g) => !here.has(g.id) || same(g) !== same(here.get(g.id)))
    .map((g) => (here.has(g.id) ? { ...g, id: newId() } : g));
}
/** Games from a table this site saved. head and rows as parseTable gives them. Gives null for any other table. */
export function fromTable({ head, rows }, newId) {
  const at = Object.fromEntries(HEAD.map((h) => [h, head.findIndex((x) => String(x).trim() === h)]));
  if (HEAD.slice(0, 13).some((h) => at[h] < 0)) return null;
  const games = new Map();
  for (const r of rows) {
    const cell = (h) => String(r[at[h]] ?? '').replace(/^'(?=[=+\-@])/, ''),
      id = cell('Game');
    if (!id) continue;
    if (!games.has(id))
      games.set(id, {
        id: /^m[a-z0-9]{8}$/.test(id) ? id : newId(),
        keeper: cell('Goalkeeper'),
        against: cell('Against'),
        date: cell('Date'),
        half: cell('Minutes a half'),
        moments: [],
      });
    const what = Object.keys(WHAT).find((k) => WHAT[k].label === cell('What'));
    if (what)
      games.get(id).moments.push({
        what,
        how: key(WHAT[what].hows, cell('How')),
        end: key(WHAT[what].ends, cell('Result')),
        minute: cell('Minute'),
        x: cell('Meters from the goal line'),
        y: cell('Meters across'),
        gx: cell('In the goal, across'),
        gz: cell('In the goal, height'),
        x2: cell('Landed, meters from the goal line'),
        y2: cell('Landed, meters across'),
      });
  }
  return [...games.values()].map(readGame);
}
