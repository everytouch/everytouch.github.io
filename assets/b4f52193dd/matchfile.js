// Reads a match somebody brings: a StatsBomb or Wyscout file, any table with one action a row, a file saved here before, or touches tagged by hand.
// Everything ends up in the site's own format, so the replay and the report work on it. Nothing here talks to the network.
// Files come from strangers, so names are cleaned, numbers are checked and nothing is copied through as it is.
import { HOW, clamp, pack, passStats, round, shirtName, statsFor } from './pack.js';
import { buildMatch, packMatch } from './statsbomb.js';
import { newId } from './locker.js';

export const LIMIT = { bytes: 90e6, rows: 40000, players: 80 };
/** A problem the visitor can do something about. The message is shown as it is. */
export class FileProblem extends Error {}
const stop = (text) => {
  throw new FileProblem(text);
};
/** Names without anything that could be read as code, and not one of the names every JavaScript object already has. */
export const clean = (v, most = 60) => {
  const s = String(v ?? '')
    .normalize('NFC')
    .replace(/[<>&"`\\{}\p{C}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
  return s in Object.prototype ? `${s} FC` : s;
};
const number = (v) =>
    v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null,
  shirtNo = (v) => {
    const n = number(v);
    return Number.isInteger(n) && n > 0 && n < 1000 ? n : null;
  },
  color = (v, usual) => (/^#[0-9a-f]{6}$/i.test(v ?? '') ? v.toLowerCase() : usual),
  dateOf = (v) => (/^\d{4}-\d\d-\d\d$/.test(v ?? '') && !Number.isNaN(Date.parse(v)) ? v : null),
  other = (s) => (s === 'home' ? 'away' : 'home'),
  BASE = [0, 2700, 5400, 6300];

// Where each position usually is, to name somebody's position from where they played.
const SPOTS = [
  ['Goalkeeper', 1, 8, 40],
  ['Center back', 4, 30, 40],
  ['Left back', 6, 44, 11],
  ['Right back', 2, 44, 69],
  ['Midfielder', 14, 57, 40],
  ['Left winger', 21, 74, 14],
  ['Right winger', 17, 74, 66],
  ['Forward', 23, 82, 40],
];

/**
 * Builds a match from plain rows. rows: [{ n (half), t (seconds into it), side, who (any text that names one player), name, number, kind, x, y, x2, y2, ok, how, header, ended, xg, to }],
 * with places in the acting team's own direction, 120 by 80. squad: who started and who changed, when that is known.
 */
export function assemble({ home, away, colors, date, competition, rows, squad, ends = {}, score, id = newId() }) {
  const names = { home: clean(home) || 'Home', away: clean(away) || 'Away' };
  if (names.home === names.away) names.away = `${names.away} (away)`;
  rows = rows.filter(
    (r) => Number.isFinite(r.t) && Number.isFinite(r.x) && Number.isFinite(r.y) && r.n >= 1 && r.n <= 4,
  );
  if (rows.length < 10)
    stop('Fewer than 10 actions with a time and a place were found, so there is nothing to show yet.');
  if (rows.length > LIMIT.rows)
    stop(
      `This file has ${rows.length.toLocaleString('en-US')} actions. One match has about 2,000, so it may hold a whole season. Open one match at a time.`,
    );
  // The halves, one after the other.
  const periods = [];
  for (const n of [1, 2, 3, 4]) {
    const mine = rows.filter((r) => r.n === n);
    if (!mine.length) continue;
    const start = periods.at(-1)?.end ?? 0,
      last = Math.max(...mine.map((r) => r.t)) + 2;
    if (last > 5400) stop('One half lasts more than 90 minutes in this file. Check which column holds the time.');
    periods.push({ n, start: round(start, 2), end: round(start + Math.max(last, ends[n] ?? 0), 2) });
  }
  const startOf = Object.fromEntries(periods.map((p) => [p.n, p.start])),
    full = periods.at(-1).end;
  rows = rows
    .map((r, i) => ({ ...r, i, at: startOf[r.n] + Math.max(0, r.t), x: clamp(r.x, 0, 120), y: clamp(r.y, 0, 80) }))
    .sort((a, b) => a.at - b.at || a.i - b.i);

  // Who played, and when.
  const people = new Map(),
    add = (side, who, name, no) => {
      const key = `${side}|${who}`;
      if (!people.has(key)) {
        if (people.size >= LIMIT.players)
          stop('More than 80 players were found, so this file may hold more than one match.');
        people.set(key, {
          key,
          side,
          name: clean(name) || (shirtNo(no) ? `No. ${shirtNo(no)}` : 'Unknown'),
          number: shirtNo(no),
          first: null,
          last: 0,
          n: 0,
          x: 0,
          y: 0,
          box: 0,
          kicks: 0,
        });
      }
      return people.get(key);
    };
  // A change made during the break belongs to the end of the half before it.
  const at = (v) => {
    const half = v && periods.find((q) => q.n === v[0]);
    return half ? Math.min(half.end, half.start + v[1]) : undefined;
  };
  for (const p of squad ?? [])
    Object.assign(add(p.side, p.who, p.name, p.number), {
      on: p.starts ? 0 : at(p.on),
      off: at(p.off),
      gk: p.goalkeeper,
    });
  for (const r of rows) {
    const p = add(r.side, r.who, r.name, r.number);
    p.first ??= r.at;
    p.last = r.at;
    p.n++;
    p.x += r.x;
    p.y += r.y;
    if (r.x < 20 && r.y > 16 && r.y < 64) p.box++;
    if (r.how === 'goalkick') p.kicks++;
    if (r.gk) p.gk = true;
  }
  for (const side of ['home', 'away']) {
    const mine = [...people.values()].filter((p) => p.side === side && (p.n || p.on !== undefined));
    if (!mine.length) stop(`No actions by ${names[side]} were found. A report needs both teams.`);
    if (squad) for (const p of mine) p.on ??= p.first;
    else {
      // Nobody says who came on. The first eleven to touch the ball started. Each later one replaces whoever had their last touch before that.
      const order = [...mine].sort((a, b) => a.first - b.first);
      order.forEach((p, i) => {
        p.on = i < 11 ? 0 : p.first;
        p.off = full;
        if (i < 11) return;
        const gone = order
          .slice(0, i)
          .filter((q) => q.off === full && q.last <= p.first)
          .sort((a, b) => a.last - b.last)[0];
        if (gone) gone.off = p.first;
      });
      // The goalkeeper is whoever takes the goal kicks and touches the ball in their own box. Right for all 970 teams this was tried on.
      if (!mine.some((p) => p.gk)) {
        const home = (p) => p.box / p.n + (p.kicks ? 1 : 0),
          best = order
            .slice(0, 11)
            .filter((p) => p.n > 1)
            .sort((a, b) => home(b) - home(a))[0];
        if (best && home(best) >= 0.4) best.gk = true;
      }
    }
  }
  const list = [...people.values()].filter((p) => p.n || p.on !== undefined),
    index = new Map(list.map((p, i) => [p.key, i])),
    players = list.map((p, i) => {
      const x = p.n ? p.x / p.n : 60,
        y = p.n ? p.y / p.n : 40,
        [position, positionId] = p.gk
          ? SPOTS[0]
          : SPOTS.slice(1).sort((a, b) => Math.hypot(a[2] - x, a[3] - y) - Math.hypot(b[2] - x, b[3] - y))[0];
      return {
        id: i + 1,
        name: p.name,
        shortName: shirtName(p.name),
        number: p.number,
        side: p.side,
        position: p.n > 4 || p.gk ? position : null,
        positionId: p.n > 4 || p.gk ? positionId : null,
        goalkeeper: Boolean(p.gk),
        spells: [[round(p.on ?? 0, 2), round(Math.min(full, p.off ?? full), 2)]],
      };
    });

  const actions = [],
    goals = [],
    seen = new Set();
  rows.forEach((r, i) => {
    const p = index.get(`${r.side}|${r.who}`),
      next = rows.slice(i + 1, i + 6).find((q) => q.n === r.n && !['foul', 'foulwon', 'aerial'].includes(q.kind)),
      a = { t: r.at, p, x: r.x, y: r.y, stats: {} },
      to = Number.isFinite(r.x2) && Number.isFinite(r.y2);
    if (to) Object.assign(a, { x2: clamp(r.x2, 0, 120), y2: clamp(r.y2, 0, 80) });
    seen.add(r.kind);
    if (r.how) {
      a.how = r.how;
      if (r.how === 'corner') seen.add('corner');
    }
    if (r.header) a.header = true;
    const stats = a.stats;
    if (r.kind === 'pass') {
      a.type = 'Pass';
      a.success = r.ok ?? Boolean(next && next.side === r.side && next.at - r.at < 12);
      if (!to && next) {
        const [x, y] = next.side === r.side ? [next.x, next.y] : [120 - next.x, 80 - next.y];
        Object.assign(a, { x2: x, y2: y });
      }
      const far = a.x2 === undefined ? 0 : Math.hypot(a.x2 - a.x, a.y2 - a.y);
      a.duration = Math.min(Math.max(0.3, far / 17), next ? Math.max(0.3, next.at - r.at) : 4);
      if (!a.success && r.ended) a.ended = r.ended;
      Object.assign(stats, passStats(a));
      if (r.how === 'corner') stats.corners = 1;
      if (a.success && next && next.side === r.side && next.who !== r.who)
        actions.push({
          t: Math.min(next.at, r.at + a.duration),
          p: index.get(`${next.side}|${next.who}`),
          type: 'Ball Receipt',
          x: a.x2,
          y: a.y2,
        });
      if (a.success && next?.kind === 'shot' && next.side === r.side && next.who !== r.who && next.at - r.at < 10) {
        stats.chances_created = 1;
        if (next.ok) stats.assists = 1;
      }
    } else if (r.kind === 'shot') {
      a.type = 'Shot';
      a.success = Boolean(r.ok);
      if (!to) Object.assign(a, { x2: 120, y2: 40 });
      a.duration = 0.8;
      if (!a.success && r.ended) a.ended = r.ended;
      stats.shots = 1;
      if (a.success) stats.goals = 1;
      if (a.success || r.ended === 'saved') stats.shots_on_target = 1;
      if (r.ended) seen.add('shot ended');
      if (Number.isFinite(r.xg)) stats.xg = clamp(r.xg, 0, 1);
      if (a.success) goals.push({ t: round(r.at, 2), side: r.side, playerId: p + 1, ownGoal: false });
    } else if (r.kind === 'owngoal') {
      a.type = 'Touch';
      goals.push({ t: round(r.at, 2), side: other(r.side), playerId: p + 1, ownGoal: true });
    } else if (r.kind === 'dribble') {
      a.type = 'Dribble';
      a.success = r.ok !== false;
      stats.dribbles_attempted = 1;
      if (a.success) stats.dribbles = 1;
    } else if (r.kind === 'carry') {
      a.type = 'Carry';
      if (!to && next && next.side === r.side) Object.assign(a, { x2: next.x, y2: next.y });
      if (a.x2 !== undefined) {
        a.duration = Math.min(8, next ? Math.max(0.2, next.at - r.at) : 1);
        if (Math.hypot(a.x2 - a.x, a.y2 - a.y) >= 5) stats.carries = 1;
      }
    } else if (r.kind === 'tackle') {
      a.type = 'Duel';
      stats.tackles = 1;
      if (r.ok !== false) stats.tackles_won = 1;
    } else if (r.kind === 'aerial') {
      a.type = 'Aerial';
      if (r.ok !== false) stats.aerials_won = 1;
    } else if (r.kind === 'interception') {
      a.type = 'Interception';
      stats.interceptions = 1;
    } else if (r.kind === 'clearance') {
      a.type = 'Clearance';
      stats.clearances = 1;
    } else if (r.kind === 'recovery') {
      a.type = 'Ball Recovery';
      stats.recoveries = 1;
    } else if (r.kind === 'foul') {
      a.type = 'Foul Committed';
      stats.fouls = 1;
    } else if (r.kind === 'foulwon') {
      a.type = 'Foul Won';
      stats.fouls_won = 1;
    } else if (r.kind === 'keeper') a.type = 'Goal Keeper';
    else a.type = 'Touch';
    actions.push(a);
  });
  const shots = rows.filter((r) => r.kind === 'shot'),
    rated = shots.length > 0 && shots.every((r) => Number.isFinite(r.xg)),
    counted = new Set(actions.flatMap((a) => Object.keys(a.stats ?? {}))),
    keys = [
      'touches',
      'passes',
      'passes_attempted',
      'progressive_passes',
      'passes_into_box',
      'chances_created',
      'assists',
      'shots',
      'shots_on_target',
      'goals',
      ...counted,
    ].filter((k) => k !== 'xg' || rated);
  if (!rated) for (const a of actions) if (a.stats) delete a.stats.xg;
  const lacks = [
    ...(['tackle', 'interception', 'foul'].some((k) => seen.has(k)) ? [] : ['press']),
    ...(seen.has('corner') ? [] : ['sets']),
    ...(seen.has('shot ended') || !shots.length ? [] : ['target']),
  ];
  const count = (side) => goals.filter((g) => g.side === side).length;
  return pack({
    match: {
      id,
      open: true,
      source: 'own',
      date: dateOf(date),
      competition: clean(competition, 80) || null,
      home: names.home,
      away: names.away,
      homeShort: names.home,
      awayShort: names.away,
      homeScore: Number.isInteger(score?.[0]) ? clamp(score[0], 0, 99) : count('home'),
      awayScore: Number.isInteger(score?.[1]) ? clamp(score[1], 0, 99) : count('away'),
      colors: [color(colors?.[0], '#0b6b45'), color(colors?.[1], '#b8352a')],
      duration: full,
      periods,
      lacks,
    },
    stats: statsFor([...new Set(keys)]),
    players,
    goals,
    actions,
  });
}

// ---------- A table: one action a row ----------
/** Reads comma, semicolon or tab separated text, with quotes. least: how many rows there have to be, the names of the columns included. */
export function parseTable(text, least = 11) {
  text = text.replace(/^\ufeff/, '');
  const first = text.slice(0, text.search(/[\r\n]|$/)),
    split = [',', ';', '\t'].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0],
    rows = [];
  let row = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === split || c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      cell = '';
      if (c !== split) {
        if (row.length > 1 || row[0]) rows.push(row);
        row = [];
        if (rows.length > LIMIT.rows + 1)
          stop(
            'This table has more than 40,000 rows. One match has about 2,000, so it may hold a whole season. Open one match at a time.',
          );
      }
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell.trim());
    if (row.length > 1 || row[0]) rows.push(row);
  }
  if (rows[0]?.length > 200)
    stop('This table has more than 200 columns. Keep the ones about who, what, when and where.');
  // Where semicolons split the cells, a comma is a decimal point.
  if (split === ';')
    for (const r of rows.slice(1))
      for (const [i, v] of r.entries()) if (/^-?\d+,\d+$/.test(v)) r[i] = v.replace(',', '.');
  if (rows.length < least) stop('This table has fewer than 10 rows, so there is no match in it.');
  if (rows[0].length < 5)
    stop('This table has fewer than 5 columns. It needs at least a time, a team, a player, an action and a place.');
  return { head: rows[0].map((h, i) => clean(h) || `Column ${i + 1}`), rows: rows.slice(1) };
}
/** The columns a match can use: [key, what the page calls it, must it be there, names it goes by, best first]. */
export const COLUMNS = [
  ['team', 'Team', true, ['teamname', 'team', 'club', 'side', 'squad', 'teamid']],
  ['player', 'Player', true, ['playername', 'player', 'name', 'from', 'playerid']],
  ['number', 'Shirt number', false, ['shirtnumber', 'jerseynumber', 'jersey', 'shirt', 'number', 'no']],
  [
    'action',
    'Action',
    true,
    ['typeprimary', 'eventtype', 'eventname', 'typename', 'actiontype', 'action', 'event', 'type'],
  ],
  [
    'detail',
    'More about the action',
    false,
    [
      'subeventname',
      'subtype',
      'subevent',
      'settype',
      'setpiecetype',
      'setpiece',
      'playtype',
      'passtype',
      'detail',
      'qualifier',
      'typesecondary',
    ],
  ],
  [
    'outcome',
    'How it ended',
    false,
    ['outcometype', 'outcome', 'resultname', 'result', 'success', 'successful', 'accurate', 'complete'],
  ],
  ['period', 'Half', false, ['matchperiod', 'periodid', 'period', 'half']],
  [
    'time',
    'Time',
    false,
    ['timeseconds', 'matchtime', 'gametime', 'timestamp', 'time', 'clock', 'starttime', 'eventtime', 'eventsec'],
  ],
  ['minute', 'Minute', false, ['minute', 'min', 'mins', 'timemin']],
  ['second', 'Second', false, ['second', 'seconds', 'sec', 'timesec']],
  ['x', 'Along the pitch', true, ['x', 'startx', 'xstart', 'locationx', 'coordinatesx', 'x1', 'posx', 'fromx']],
  ['y', 'Across the pitch', true, ['y', 'starty', 'ystart', 'locationy', 'coordinatesy', 'y1', 'posy', 'fromy']],
  ['x2', 'Where it went, along', false, ['endx', 'xend', 'x2', 'endlocationx', 'endcoordinatesx', 'passendx', 'tox']],
  ['y2', 'Where it went, across', false, ['endy', 'yend', 'y2', 'endlocationy', 'endcoordinatesy', 'passendy', 'toy']],
  ['xg', 'Expected goals', false, ['xg', 'expectedgoals', 'statsbombxg', 'shotxg', 'shotstatsbombxg']],
];
/** Which column holds what, from the names on top: { team: 3, … }. */
export function guessColumns(head) {
  const plain = head.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, '')),
    taken = new Set(),
    out = {};
  for (const [key, , , names] of COLUMNS)
    for (const n of names) {
      const i = plain.findIndex((h, j) => h === n && !taken.has(j));
      if (i < 0) continue;
      out[key] = i;
      taken.add(i);
      break;
    }
  return out;
}
/** What the page offers for each word in the action column. */
export const KINDS = [
  ['pass', 'Pass'],
  ['pass:corner', 'Corner'],
  ['pass:freekick', 'Free kick'],
  ['pass:throwin', 'Throw-in'],
  ['pass:goalkick', 'Goal kick'],
  ['pass:kickoff', 'Kick-off'],
  ['shot', 'Shot'],
  ['goal', 'Goal'],
  ['shot:penalty', 'Penalty'],
  ['shot:freekick', 'Free kick shot'],
  ['owngoal', 'Own goal'],
  ['dribble', 'Dribble past somebody'],
  ['carry', 'Run with the ball'],
  ['tackle', 'Tackle or duel'],
  ['aerial', 'Header duel'],
  ['interception', 'Interception'],
  ['recovery', 'Loose ball won'],
  ['clearance', 'Clearance'],
  ['foul', 'Foul'],
  ['foulwon', 'Foul won'],
  ['keeper', 'Goalkeeper'],
  ['touch', 'Other touch'],
  ['skip', 'Leave out'],
];
/** What an action's words mean. `carries`: this file calls a run with the ball a dribble. */
export function kindOf(words, carries = false) {
  const w = words.toLowerCase().replace(/[_-]+/g, ' ');
  if (/own ?goal/.test(w)) return 'owngoal';
  if (/goal ?kick/.test(w)) return 'pass:goalkick';
  if (/keeper|\bsave|punch|\bclaim|smother/.test(w) && !/shot|attempt/.test(w)) return 'keeper';
  if (/foul won|was fouled|^fouled/.test(w)) return 'foulwon';
  if (/foul|infraction|handball/.test(w)) return 'foul';
  if (/penalt/.test(w)) return 'shot:penalty';
  if (/shot|attempt|miss(ed)?\b|woodwork|\bpost\b/.test(w) && !/block(ed)? shot|shot block/.test(w))
    return /free ?kick/.test(w) ? 'shot:freekick' : 'shot';
  if (/^goal$/.test(w)) return 'goal';
  if (/corner/.test(w)) return 'pass:corner';
  if (/free ?kick/.test(w)) return 'pass:freekick';
  if (/throw/.test(w)) return 'pass:throwin';
  if (/kick ?off/.test(w)) return 'pass:kickoff';
  if (/^pass\b/.test(w)) return 'pass';
  if (/interception|intercept/.test(w)) return 'interception';
  if (/clear/.test(w)) return 'clearance';
  if (/take ?on|beat/.test(w)) return 'dribble';
  if (/dribble/.test(w)) return carries ? 'carry' : 'dribble';
  if (/carry|carries|acceleration|run with/.test(w)) return 'carry';
  if (/aerial|air duel|header duel/.test(w)) return 'aerial';
  if (/tackle|duel|challenge/.test(w)) return 'tackle';
  if (/recover|ball win|loose ball/.test(w)) return 'recovery';
  if (/pass|cross|through ball|long ball|launch/.test(w)) return 'pass';
  if (/touch|control|receipt|receiv|dispossess|miscontrol|block/.test(w)) return 'touch';
  return 'skip';
}
const YES = /^(1|1\.0|true|yes|y|ok|good|won|win|success(ful)?|completed?|accurate|goal|scored)$/i,
  NO =
    /^(0|0\.0|false|no|n|bad|lost|fail(ed|ure)?|unsuccessful|incomplete|inaccurate|out|offside|off ?side|intercepted|blocked|missed?)$/i;
/** "Goal" and "Shot - goal" are goals. "Attempt at goal", "no goal" and "wide of goal" are not. */
const scored = (end, word) =>
  [end, word].some((w) => /^(goal|scored)$|(shot|header|kick|penalty|attempt)[ :_-]+(goal|scored)$/i.test(w.trim()));
const endOf = (w) =>
  /block/i.test(w)
    ? 'blocked'
    : /sav|on ?target/i.test(w) && !/off ?t/i.test(w)
      ? 'saved'
      : /post|bar\b|woodwork/i.test(w)
        ? 'post'
        : /miss|wide|over|off ?t|wayward/i.test(w)
          ? 'missed'
          : undefined;
/** Seconds from "1:02:03.5", "62:03", "62.5" or 3723. */
export const secondsOf = (v) => {
  const s = String(v ?? '')
    .trim()
    .replace(/^0 days /, '');
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const parts = s.replace(',', '.').split(':').map(Number);
  return parts.length > 1 && parts.length < 4 && parts.every(Number.isFinite)
    ? parts.reduce((n, p) => n * 60 + p, 0)
    : null;
};
const halfOf = (v) => {
  const s = String(v ?? '').toLowerCase();
  return /^(e1|1e|et1|3)|first ?(half)? ?(of )?extra/.test(s)
    ? 3
    : /^(e2|2e|et2|4)|second ?(half)? ?(of )?extra/.test(s)
      ? 4
      : /^(p|ps|5)$|penal|shoot/.test(s)
        ? 5
        : /2|second/.test(s)
          ? 2
          : /1|first/.test(s)
            ? 1
            : null;
};
export const SCALES = [
  ['100', '0 to 100 both ways', 100, 100],
  ['statsbomb', '120 by 80', 120, 80],
  ['metres', '105 by 68 meters', 105, 68],
  ['one', '0 to 1 both ways', 1, 1],
  ['middle', 'Meters from the center spot', 105, 68],
];
/** Everything the page has to settle before a table can be read, guessed from the table itself. */
export function guessTable({ head, rows }) {
  const col = guessColumns(head),
    get = (r, k) => (col[k] === undefined ? '' : (r[col[k]] ?? '')),
    xs = rows.map((r) => number(get(r, 'x'))).filter((v) => v !== null),
    ys = rows.map((r) => number(get(r, 'y'))).filter((v) => v !== null),
    top = (l) => l.reduce((m, v) => Math.max(m, v), -Infinity),
    low = (l) => l.reduce((m, v) => Math.min(m, v), Infinity);
  const scale =
      low(xs) < -5
        ? 'middle'
        : top(xs) <= 1.05
          ? 'one'
          : top(xs) > 106.5
            ? 'statsbomb'
            : top(ys) > 81 || top(xs) <= 100.5
              ? '100'
              : 'metres',
    teams = [...new Set(rows.map((r) => clean(get(r, 'team'))).filter(Boolean))],
    options = { col, scale, flip: false, way: 'own', home: teams[0] ?? '', away: teams[1] ?? '', teams, kinds: {} };
  options.way = guessWay({ head, rows }, options);
  return options;
}
/** The words in the action column, with how often each comes and what it was read as. */
export function wordsOf({ rows }, { col, kinds = {} }) {
  const count = new Map(),
    get = (r, k) => (col[k] === undefined ? '' : (r[col[k]] ?? ''));
  for (const r of rows) {
    const w = clean(`${get(r, 'action')} ${get(r, 'detail')}`, 80);
    if (w) count.set(w, (count.get(w) ?? 0) + 1);
  }
  const carries = [...count.keys()].some((w) => /take.?on/i.test(w));
  return [...count]
    .sort((a, b) => b[1] - a[1])
    .map(([word, n]) => ({ word, n, kind: kinds[word] ?? kindOf(word, carries) }));
}
/** A table's rows in the shape assemble() wants, with places still as they were on the pitch. */
function plainRows(table, options) {
  const { col, scale, flip, home, away } = options,
    get = (r, k) => (col[k] === undefined ? '' : (r[col[k]] ?? '')),
    [, , long, wide] = SCALES.find(([k]) => k === scale) ?? SCALES[0],
    shift = scale === 'middle' ? 0.5 : 0,
    X = (v) => (number(v) === null ? undefined : (number(v) / long + shift) * 120),
    Y = (v) => {
      if (number(v) === null) return undefined;
      const y = (number(v) / wide + shift) * 80;
      return flip ? 80 - y : y;
    },
    kinds = new Map(wordsOf(table, options).map((w) => [w.word, w.kind])),
    out = [];
  for (const r of table.rows) {
    const team = clean(get(r, 'team')),
      side = team === home ? 'home' : team === away ? 'away' : null,
      word = clean(`${get(r, 'action')} ${get(r, 'detail')}`, 80),
      [read, how] = (kinds.get(word) ?? 'skip').split(':'),
      end = get(r, 'outcome'),
      kind = read === 'pass' && how && scored(end, '') ? 'shot' : read; // a free kick that ended in a goal was a shot
    if (!side || kind === 'skip') continue;
    const minute = number(get(r, 'minute')),
      t = minute !== null ? minute * 60 + (number(get(r, 'second')) ?? 0) : secondsOf(get(r, 'time')),
      half = col.period === undefined ? null : halfOf(get(r, 'period'));
    if (t === null || half === 5) continue;
    const goal = kind === 'goal' || (kind === 'shot' && (YES.test(end) || scored(end, word))),
      name = clean(get(r, 'player'));
    out.push({
      n: half,
      t,
      side,
      who: `${name} ${clean(get(r, 'number'), 8)}`.trim() || 'unknown',
      name,
      number: get(r, 'number'),
      kind: kind === 'goal' ? 'shot' : kind,
      how,
      ok: kind === 'shot' || kind === 'goal' ? goal : YES.test(end) ? true : NO.test(end) ? false : undefined,
      ended: kind === 'shot' && !goal ? endOf(`${end} ${word}`) : undefined,
      header: kind === 'shot' && /head/i.test(word),
      x: X(get(r, 'x')),
      y: Y(get(r, 'y')),
      x2: X(get(r, 'x2')),
      y2: Y(get(r, 'y2')),
      xg: number(get(r, 'xg')) ?? undefined,
    });
  }
  // Halves. Without a column for them, the break is the longest quiet spell around minute 45.
  if (out.length && out.every((r) => r.n === null)) {
    const order = out.map((r) => r.t).sort((a, b) => a - b);
    let cut = Infinity,
      gap = 120;
    for (let i = 1; i < order.length; i++)
      if (order[i] - order[i - 1] > gap && order[i] > 2400 && order[i - 1] < 3600) {
        gap = order[i] - order[i - 1];
        cut = order[i];
      }
    if (cut === Infinity && order.at(-1) > 4500) cut = 2700;
    for (const r of out) r.n = r.t >= cut ? 2 : 1;
  }
  // A row that does not say its half belongs with the row before it.
  out.forEach((r, i) => {
    r.n ??= out[i - 1]?.n ?? 1;
  });
  for (const n of [1, 2, 3, 4]) {
    const mine = out.filter((r) => r.n === n),
      from = mine.reduce((m, r) => Math.min(m, r.t), Infinity),
      base = BASE[n - 1];
    if (n > 1 && from >= base * 0.97) for (const r of mine) r.t -= from > base + 90 ? from : base;
  }
  return out;
}
/** Which way the teams attack in the file, read from where the shots are. */
function guessWay(table, options) {
  const shots = plainRows(table, options).filter((r) => r.kind === 'shot' && r.x !== undefined);
  if (shots.length < 4) return 'own';
  const right = (f) => {
    const l = shots.filter(f);
    return l.length ? l.filter((r) => r.x > 60).length / l.length : null;
  };
  if (right(() => true) > 0.85) return 'own';
  const one = right((r) => r.side === 'home' && r.n === 1) ?? 1 - (right((r) => r.side === 'away' && r.n === 1) ?? 0.5),
    two = right((r) => r.side === 'home' && r.n === 2) ?? 1 - (right((r) => r.side === 'away' && r.n === 2) ?? 0.5);
  return one > 0.5 === two > 0.5 ? (one > 0.5 ? 'fixed' : 'fixedleft') : one > 0.5 ? 'right' : 'left';
}
export const WAYS = [
  ['own', 'Both teams attack to the right'],
  ['right', 'As on the pitch, home to the right first'],
  ['left', 'As on the pitch, home to the left first'],
  ['fixed', 'Home always to the right'],
  ['fixedleft', 'Home always to the left'],
];
/** Turns places into the acting team's own direction. */
export function turned(r, way) {
  if (way === 'own') return r;
  const late = r.n % 2 === 0,
    homeRight = way === 'fixed' || (way === 'right' && !late) || (way === 'left' && late);
  if ((r.side === 'home') === homeRight) return r;
  const f = (v, size) => (v === undefined ? v : size - v);
  return { ...r, x: f(r.x, 120), y: f(r.y, 80), x2: f(r.x2, 120), y2: f(r.y2, 80) };
}
export function fromTable(table, options, about = {}) {
  for (const [key, label, must] of COLUMNS)
    if (must && options.col[key] === undefined) stop(`Choose the column for: ${label}.`);
  if (options.col.time === undefined && options.col.minute === undefined)
    stop('Choose the column for the time, or for the minute.');
  if (!options.home || !options.away || options.home === options.away) stop('Choose two different teams.');
  const rows = plainRows(table, options).map((r) => turned(r, options.way));
  return assemble({ home: options.home, away: options.away, rows, ...about });
}

// ---------- Files from data companies ----------
const isStatsBomb = (d) =>
    Array.isArray(d) && d.length > 20 && d.some((e) => e?.type?.name === 'Starting XI' && e.tactics?.lineup),
  isWyscout = (d) => Array.isArray(d?.events) && d.events.length > 20 && typeof d.events[0]?.type?.primary === 'string';
/** A StatsBomb events file, with the lineups file when there is one. */
export function fromStatsBomb(events, lineups, about = {}) {
  if (events.length > LIMIT.rows)
    stop('This file has more than 40,000 events, so it may hold a whole season. Open one match at a time.');
  const teams = [...new Map(events.filter((e) => e?.team?.name).map((e) => [e.team.id, e.team.name])).values()]
      .map((t) => clean(t))
      .slice(0, 2),
    known = new Map();
  for (const e of events) {
    for (const p of e?.tactics?.lineup ?? [])
      known.set(p.player.id, {
        team: e.team.name,
        player_id: p.player.id,
        player_name: p.player.name,
        jersey_number: p.jersey_number,
      });
    const sub = e?.substitution?.replacement;
    if (sub && !known.has(sub.id))
      known.set(sub.id, { team: e.team.name, player_id: sub.id, player_name: sub.name, jersey_number: null });
    if (e?.player && e.team && !known.has(e.player.id))
      known.set(e.player.id, {
        team: e.team.name,
        player_id: e.player.id,
        player_name: e.player.name,
        jersey_number: null,
      });
  }
  for (const t of Array.isArray(lineups) ? lineups : [])
    for (const p of t?.lineup ?? []) known.set(p.player_id, { team: t.team_name, ...p });
  if (teams.length < 2) stop('This file names only one team.');
  const roster = [...known.values()].map((p) => ({
      ...p,
      player_name: clean(p.player_name),
      player_nickname: p.player_nickname ? clean(p.player_nickname) : null,
      jersey_number: shirtNo(p.jersey_number),
    })),
    [home, away] = about.swap ? [teams[1], teams[0]] : teams,
    tidy = events
      .map((e) => (e?.team ? { ...e, team: { ...e.team, name: clean(e.team.name) } } : e))
      .filter((e) => e?.type?.name && e.timestamp && e.team),
    meta = { home, away, homeShort: home, awayShort: away };
  let made;
  try {
    made = buildMatch(tidy, [{ lineup: roster }], meta);
  } catch {
    stop('This looks like a StatsBomb events file, but part of it is missing or damaged.');
  }
  const count = (s) => made.goals.filter((g) => g.side === s).length;
  Object.assign(made.match, {
    id: newId(),
    open: true,
    source: 'own',
    date: dateOf(about.date),
    competition: clean(about.competition, 80) || null,
    homeScore: count('home'),
    awayScore: count('away'),
    colors: [color(about.colors?.[0], '#0b6b45'), color(about.colors?.[1], '#b8352a')],
    lacks: [],
  });
  return fromHere(packMatch(made), about);
}
/** A Wyscout events file (version 3 of their API). */
function fromWyscout(data, about = {}) {
  const teams = [
      ...new Map(data.events.filter((e) => e.team?.name).map((e) => [e.team.id, clean(e.team.name)])).values(),
    ],
    [home, away] = about.swap ? [teams[1], teams[0]] : teams;
  if (teams.length < 2) stop('This file names only one team.');
  const rows = [];
  for (const e of data.events) {
    if (typeof e.type?.primary !== 'string' || e.type.primary === 'shot_against') continue; // the goalkeeper's side of a shot already counted
    const more = Array.isArray(e.type.secondary) ? e.type.secondary.join(' ') : '',
      [read, how] = kindOf(
        e.type.primary === 'duel'
          ? `${/aerial/.test(more) ? 'aerial' : /defensive/.test(more) ? 'tackle' : /dribble/.test(more) ? 'take on' : 'skip'}`
          : e.type.primary === 'touch' && e.carry
            ? 'carry'
            : e.type.primary.replace('own_goal', 'own goal'),
      ).split(':'),
      kind = e.shot ? 'shot' : read; // a free kick or corner can be a shot as well
    if (kind === 'skip' || !e.player || !e.location) continue;
    const scale = (p) => (p ? [p.x * 1.2, p.y * 0.8] : []),
      [x, y] = scale(e.location),
      [x2, y2] = scale(e.pass?.endLocation ?? e.carry?.endLocation);
    rows.push({
      n: halfOf(e.matchPeriod),
      t: (number(e.minute) ?? 0) * 60 + (number(e.second) ?? 0),
      side: clean(e.team.name) === home ? 'home' : 'away',
      who: String(e.player.id),
      name: clean(e.player.name),
      gk: /^GK/.test(e.player.position ?? ''),
      kind,
      how: how ?? undefined,
      ok: e.shot
        ? Boolean(e.shot.isGoal)
        : e.pass
          ? Boolean(e.pass.accurate)
          : (e.groundDuel?.stoppedProgress ?? e.groundDuel?.keptPossession ?? e.aerialDuel?.firstTouch),
      ended:
        e.shot && !e.shot.isGoal ? (e.shot.onTarget ? 'saved' : /block/.test(more) ? 'blocked' : 'missed') : undefined,
      header: /head/.test(e.shot?.bodyPart ?? ''),
      xg: number(e.shot?.xg) ?? undefined,
      x,
      y,
      x2,
      y2,
    });
  }
  for (const r of rows) if (r.n > 1 && r.n < 5) r.t -= BASE[r.n - 1];
  return assemble({ home, away, rows, ...about });
}
/** A match saved from this site. It is taken apart and put together again, so a changed file cannot carry anything along. */
function fromHere(file, about = {}) {
  const stats = Array.isArray(file.stats) ? file.stats.map((s) => String(s?.key)) : [],
    bad = () => stop('This match file is damaged.');
  if (
    !Array.isArray(file.players) ||
    !Array.isArray(file.types) ||
    file.actions.length > LIMIT.rows ||
    file.players.length > LIMIT.players
  )
    bad();
  const TYPES = new Set([
      'Pass',
      'Ball Receipt',
      'Carry',
      'Dribble',
      'Shot',
      'Clearance',
      'Interception',
      'Ball Recovery',
      'Touch',
      'Duel',
      'Aerial',
      'Contest',
      'Foul Committed',
      'Foul Won',
      'Goal Keeper',
      'Block',
      'Pressure',
      'Miscontrol',
      'Dispossessed',
    ]),
    known = statsFor(stats),
    n = (v, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : bad()),
    end = n(file.match.duration, 60, 12000),
    names = [clean(file.match.homeShort) || 'Home', clean(file.match.awayShort) || 'Away'],
    side = (v) => (v === 'away' ? 'away' : 'home'),
    sizes = file.players.length;
  const players = file.players.map((p, i) => ({
      id: i + 1,
      name: clean(p?.name) || 'Unknown',
      shortName: clean(p?.shortName, 30) || shirtName(clean(p?.name) || 'Unknown'),
      number: shirtNo(p?.number),
      side: side(p?.side),
      position: p?.position ? clean(p.position, 40) : null,
      positionId: Number.isInteger(p?.positionId) && p.positionId > 0 && p.positionId < 26 ? p.positionId : null,
      goalkeeper: Boolean(p?.goalkeeper),
      spells: (Array.isArray(p?.spells) ? p.spells : []).slice(0, 6).map((s) => [n(s?.[0], 0, end), n(s?.[1], 0, end)]),
    })),
    place = new Map(file.players.map((p, i) => [p?.id, i + 1]));
  const actions = file.actions
    .filter(
      (a) => Array.isArray(a) && a[1] >= 0 && a[1] < sizes && Number.isInteger(a[1]) && TYPES.has(file.types[a[2]]),
    )
    .map((a) => [
      n(a[0], 0, end),
      a[1],
      a[2],
      n(a[3], 0, 120),
      n(a[4], 0, 80),
      Number.isInteger(a[5]) && a[5] > 0 ? a[5] : 0,
      // where it went, how long that took, whether it worked, expected goals, and the note about how it began and ended
      ...[120, 80, 600, 1, 1, 255].map((most, i) => (Number.isFinite(a[6 + i]) ? clamp(a[6 + i], 0, most) : null)),
    ]);
  if (actions.length < 10 || known.length !== stats.length) bad();
  const periods = (Array.isArray(file.match.periods) ? file.match.periods : bad()).slice(0, 4).map((p, i) => ({
    n: [1, 2, 3, 4].includes(p?.n) ? p.n : i + 1,
    start: n(p?.start, 0, end),
    end: n(p?.end, 0, end),
  }));
  if (!periods.length) bad();
  return {
    match: {
      id: newId(),
      open: true,
      source: 'own',
      date: dateOf(file.match.date),
      competition: clean(file.match.competition, 80) || null,
      home: names[0],
      away: names[1],
      homeShort: names[0],
      awayShort: names[1],
      homeScore: n(file.match.homeScore, 0, 99),
      awayScore: n(file.match.awayScore, 0, 99),
      colors: [
        color(file.match.colors?.[0] ?? about.colors?.[0], '#0b6b45'),
        color(file.match.colors?.[1] ?? about.colors?.[1], '#b8352a'),
      ],
      duration: end,
      periods,
      lacks: ['press', 'sets', 'target'].filter((k) => file.match.lacks?.includes?.(k)),
    },
    stats: known,
    players,
    goals: (Array.isArray(file.goals) ? file.goals : []).slice(0, 60).map((g) => ({
      t: n(g?.t, 0, end),
      side: side(g?.side),
      playerId: place.get(g?.playerId) ?? null,
      ownGoal: Boolean(g?.ownGoal),
    })),
    types: file.types.map((t) => (TYPES.has(t) ? t : 'Touch')),
    actions,
    // where the others stood at each shot, when the file says
    sightings: (Array.isArray(file.sightings) ? file.sightings : [])
      .slice(0, 4000)
      .filter((v) => Array.isArray(v) && Number.isInteger(v[1]) && v[1] >= 0 && v[1] < sizes)
      .map((v) => [n(v[0], 0, end), v[1], n(v[2], 0, 120), n(v[3], 0, 80)]),
  };
}
/**
 * Works out what a file is. Gives { match } when it can be read straight away, { table } when the page has to ask which column is which,
 * { lineups } for the second half of a StatsBomb pair, or { many } for a file with every match somebody kept.
 */
export function readFile(text, about = {}) {
  if (text.length > LIMIT.bytes)
    stop('This file is larger than 90 MB. One match is far smaller, so it may hold a whole season.');
  const first = text.trimStart()[0];
  if (first === '<') stop('This is an XML or web page file. Export the match as a table (CSV) or as JSON.');
  if (first !== '{' && first !== '[') return { table: parseTable(text) };
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    stop('This file starts like JSON but does not finish properly. It may not have downloaded completely.');
  }
  if (isStatsBomb(data)) return { from: 'StatsBomb', events: data, match: fromStatsBomb(data, about.lineups, about) };
  if (Array.isArray(data) && data[0]?.lineup && data[0].team_name) return { lineups: data };
  if (isWyscout(data)) return { from: 'Wyscout', match: fromWyscout(data, about) };
  if (Array.isArray(data?.matches))
    return {
      many: data.matches
        .slice(0, 200)
        .filter((f) => f?.match && Array.isArray(f.actions))
        .map((f) => fromHere(f, about)),
    };
  if (data?.match && Array.isArray(data.actions)) return { from: 'Every Touch', match: fromHere(data, about) };
  if (Array.isArray(data) && data.length > 10 && data[0] && typeof data[0] === 'object') {
    // A list of flat records is a table by another name.
    const head = [...new Set(data.slice(0, 50).flatMap((r) => Object.keys(r ?? {})))].slice(0, 200);
    return {
      table: {
        head: head.map((x) => clean(x)),
        rows: data
          .slice(0, LIMIT.rows)
          .map((r) => head.map((k) => (r?.[k] === null || typeof r?.[k] === 'object' ? '' : String(r?.[k] ?? '')))),
      },
    };
  }
  stop(
    'This JSON is in a shape this page does not know. StatsBomb and Wyscout event files work, and so does any table with one action a row.',
  );
}
export const HOWS = Object.keys(HOW);
