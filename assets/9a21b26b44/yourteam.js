// Your team: every match of one team kept in this browser, added up. The same numbers as a team report, for a team nobody else follows.
import { $, getJSON, param, ready, setParams, sorry } from './site.js';
import { day, esc } from './views.js';
import { look, whose } from './clubs.js';
import { unpackMatch } from './engine.js';
import { openDanger } from './danger.js';
import { openXG } from './xg.js';
import { measure } from './measure.js';
import { laneSheet, partSheet, runSheet, shotSquares } from './draw.js';
import { loadAll } from './locker.js';
import { save, toCSV } from './csv.js';
import { keeperPanel, keeperTable, keepers, together } from './keeper.js';

const SAMPLE = param('sample') === '1',
  other = (s) => (s === 'home' ? 'away' : 'home'),
  percent = (v) => `${Math.round(v * 100)}%`,
  mean = (list, f) => {
    const l = list.map(f).filter((v) => v !== null && Number.isFinite(v));
    return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
  },
  put = (v, d = 1) =>
    v === null || v === undefined
      ? '–'
      : v
          .toFixed(d)
          .replace(/^-(?=0\.?0*$)/, '')
          .replace(/^-/, '−');

const COLUMNS = [
  ['Games', (p) => p.games, 0, 'Matches played'],
  ['Min', (p) => p.minutes, 0, 'Minutes played'],
  ['Goals', (p) => p.goals, 0, 'Goals scored'],
  ['Assists', (p) => p.assists, 0, 'Passes that led straight to a goal'],
  ['Shots', (p) => p.shots, 0, 'All shots'],
  ['xG', (p) => p.xg, 2, 'Expected goals of their shots'],
  ['xA', (p) => p.xa, 2, 'Expected goals of the shots their passes led to'],
  ['Into box', (p) => p.passes_into_box, 0, 'Completed passes into the penalty area'],
  ['Danger', (p) => p.danger, 2, 'How much more likely a goal was after their passes and runs, in goals'],
  ['Beat a man', (p) => p.dribbles, 0, 'Dribbles that worked'],
  ['Duels won', (p) => p.tackles_won, 0, 'Times they stopped the player with the ball'],
  ['Cut out', (p) => p.interceptions, 0, 'Interceptions'],
];

const [danger, models] = await Promise.all([
  getJSON('data/danger.json').catch(() => null),
  getJSON('data/xg.json').catch(() => null),
]);
/** The matches: this browser's own, or the example's. */
async function files() {
  if (!SAMPLE) return loadAll().catch(() => []);
  const games = (await getJSON('data/replays.json')).filter(
    (g) => g.comp === 'world-cup' && [g.home, g.away].includes('France'),
  );
  return Promise.all(games.map((g) => getJSON(`data/replays/${g.id}.json`)));
}
if (!danger || !models) sorry($('team'));
else {
  const found = await files().catch(() => null);
  if (!found) sorry($('team'));
  else start(found);
}

function start(list) {
  ready($('team'));
  const names = new Map();
  for (const f of list)
    for (const s of ['home', 'away']) names.set(f.match[`${s}Short`], (names.get(f.match[`${s}Short`]) ?? 0) + 1);
  const teams = [...names].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  $('empty').hidden = teams.length > 0;
  $('team').hidden = !teams.length;
  if (!teams.length) return;
  const D = openDanger(danger),
    done = new Map(),
    // Each match is measured once, however often the team is changed.
    measured = (f) => {
      if (!done.has(f)) {
        const data = unpackMatch(f);
        done.set(f, { data, m: measure(data, D, openXG(models, f.match.source)) });
      }
      return done.get(f);
    };
  $('who').innerHTML = teams.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join('');
  const asked = SAMPLE ? 'France' : param('team');
  $('who').value = names.has(asked) ? asked : teams[0][0];
  $('who').closest('label').hidden = SAMPLE || teams.length < 2;
  $('sampleNote').hidden = !SAMPLE;
  let per = 'total';
  const show = () => draw($('who').value, list, measured, per);
  $('who').onchange = () => {
    setParams({ team: $('who').value });
    show();
  };
  $('per').onchange = (e) => {
    per = e.target.value;
    show();
  };
  $('print').onclick = () => print();
  show();
}

/** Everybody who played, added up over the matches. A player is the same person in two matches when the name is the same, or the number where there is no name. */
function people(games) {
  const all = new Map();
  for (const g of games)
    for (const p of g.data.players) {
      const n = g.m.people.get(p.id);
      if (p.side !== g.s || p.goalkeeper || n.minutes < 1) continue;
      const row = all.get(p.name) ?? { name: p.name, short: p.shortName, number: p.number, games: 0 };
      row.games++;
      row.number = p.number ?? row.number;
      for (const [k, v] of Object.entries(n)) if (typeof v === 'number' && k !== 'id') row[k] = (row[k] ?? 0) + v;
      all.set(p.name, row);
    }
  return [...all.values()].sort((a, b) => b.minutes - a.minutes);
}

function draw(team, list, measured, per) {
  const games = list
      .filter((f) => [f.match.homeShort, f.match.awayShort].includes(team))
      .map((f) => {
        const s = f.match.homeShort === team ? 'home' : 'away',
          { data, m } = measured(f);
        return {
          f,
          data,
          m,
          s,
          us: m.team[s],
          them: m.team[other(s)],
          match: f.match,
          against: f.match[`${other(s)}Short`],
        };
      })
      .sort((a, b) => (a.match.date ?? '').localeCompare(b.match.date ?? '')),
    score = (g) => [g.match[`${g.s}Score`], g.match[`${other(g.s)}Score`]],
    result = (g) => {
      const [a, b] = score(g);
      return a > b ? 'W' : a < b ? 'L' : 'D';
    },
    count = (r) => games.filter((g) => result(g) === r).length,
    avg = (f) => mean(games, f),
    n = games.length;
  $('name').textContent = team;
  document.title = `${team}, all matches: ${document.title.split(': ').at(-1)}`;
  $('record').textContent =
    `${n} ${n === 1 ? 'match' : 'matches'}: ${count('W')} won, ${count('D')} drawn, ${count('L')} lost.`;
  $('team').style.setProperty('--team', look(team)[1]);

  // What stands out, in sentences worked out from the numbers.
  const said = [
      `They made ${put(
        avg((g) => g.us.xg),
        2,
      )} expected goals a match and allowed ${put(
        avg((g) => g.them.xg),
        2,
      )}. They scored ${put(
        avg((g) => score(g)[0]),
        2,
      )} and conceded ${put(
        avg((g) => score(g)[1]),
        2,
      )}.`,
    ],
    lanes = (who) => ['left', 'middle', 'right'].map((k) => [k, games.reduce((t, g) => t + g[who].entries[k], 0)]),
    lead = (l) => {
      const all = l.reduce((t, [, v]) => t + v, 0),
        [k, v] = [...l].sort((a, b) => b[1] - a[1])[0];
      return all >= 30 && v / all >= 0.4 ? [k, v / all] : null;
    },
    [mine, theirs] = [lead(lanes('us')), lead(lanes('them'))];
  if (mine)
    said.push(
      `They get into the last third ${mine[0] === 'middle' ? 'through the middle' : `down the ${mine[0]}`} most: ${percent(mine[1])} of the time.`,
    );
  if (theirs)
    said.push(
      `Opponents come ${theirs[0] === 'middle' ? 'through the middle' : `down their own ${theirs[0]}`} most: ${percent(theirs[1])} of the time.`,
    );
  const set = games.reduce((t, g) => t + g.us.setGoals, 0),
    scored = games.reduce((t, g) => t + g.m.shots.filter((q) => q.goal && q.side === g.s).length, 0);
  if (set && scored) said.push(`${set} of their ${scored} goals came within 15 seconds of a corner or free kick.`);
  const crew = people(games),
    best = crew.filter((p) => p.minutes >= 60).sort((a, b) => b.danger - a.danger)[0];
  if (best?.danger > 0.1)
    said.push(
      `${esc(best.short)} did most to move the ball towards goal: passes and runs worth ${best.danger.toFixed(2)} goals in ${best.games} ${best.games === 1 ? 'match' : 'matches'}.`,
    );
  if (n < 10)
    said.push(`${n === 1 ? 'One match says' : `${n} matches say`} little about a team. Around 10 is a fair start.`);
  $('says').innerHTML = said.map((s) => `<li>${s}</li>`).join('');

  $('run').innerHTML = runSheet(
    games.map((g) => ({
      us: g.us.xg,
      them: g.them.xg,
      name: esc(g.against.length > 9 ? look(g.against)[0] : g.against),
      tip: esc(
        `${g.s === 'home' ? 'Home to' : 'Away at'} ${g.against}, ${score(g).join('–')}. Expected goals ${put(g.us.xg)}–${put(g.them.xg)}`,
      ),
    })),
    `${whose(team)} expected goals, match by match`,
    Math.max(300, $('run').clientWidth - 28),
  );
  const link = (g) => `<a class="link" href="/analysis/match/?game=${encodeURIComponent(g.match.id)}">Report</a>`;
  $('games').innerHTML =
    `<thead><tr><th scope="col">Date</th><th scope="col" class="left">Against</th><th scope="col">Score</th><th scope="col" title="Expected goals, theirs first">xG</th><th scope="col" title="Shots, theirs first">Shots</th><th scope="col" title="Share of all passes">Possession</th><th scope="col" title="Passes the other team plays in its own 60% of the pitch, for each tackle, interception or foul there. Low means hard pressing.">Passes per challenge</th><th scope="col" title="How often a pass or run took the ball into the penalty area">Into the box</th><th></th></tr></thead><tbody>${[
      ...games,
    ]
      .reverse()
      .map((g) => {
        const r = result(g);
        return `<tr><td>${g.match.date ? day(g.match.date, { day: 'numeric', month: 'short' }) : '–'}</td><th scope="row">${esc(g.against)} <small>${g.s}</small></th><td><b>${score(g).join('–')}</b> <span class="wdl ${r}">${r}</span></td><td>${put(g.us.xg)}–${put(g.them.xg)}</td><td>${g.us.shots}–${g.them.shots}</td><td>${percent(g.us.possession)}</td><td>${g.m.match.lacks?.includes('press') ? '–' : put(g.us.ppda)}</td><td>${g.us.boxed}–${g.them.boxed}</td><td>${link(g)}</td></tr>`;
      })
      .join(
        '',
      )}</tbody><tfoot><tr><td></td><th scope="row">Average</th><td>${put(avg((g) => score(g)[0]))}–${put(avg((g) => score(g)[1]))}</td><td>${put(avg((g) => g.us.xg))}–${put(avg((g) => g.them.xg))}</td><td>${put(avg((g) => g.us.shots))}–${put(avg((g) => g.them.shots))}</td><td>${percent(avg((g) => g.us.possession))}</td><td>${put(avg((g) => g.us.ppda))}</td><td>${put(avg((g) => g.us.boxed))}–${put(avg((g) => g.them.boxed))}</td><td></td></tr></tfoot>`;

  const shots = (who) => games.flatMap((g) => g.m.shots.filter((q) => (q.side === g.s) === (who === 'us'))),
    each = (l) =>
      l.length
        ? `${l.length} shots, ${(l.reduce((t, q) => t + q.xg, 0) / l.length).toFixed(2)} expected goals each`
        : 'none';
  $('shots').innerHTML = ['us', 'them']
    .map(
      (w) =>
        `<figure>${shotSquares(shots(w), w === 'us' ? `${whose(team)} shots` : 'Shots against them')}<figcaption><b>${w === 'us' ? esc(team) : 'Against them'}</b> ${each(shots(w))}</figcaption></figure>`,
    )
    .join('');
  $('lanes').innerHTML = ['us', 'them']
    .map(
      (w) =>
        `<figure>${laneSheet(Object.fromEntries(lanes(w)), w === 'us' ? `${whose(team)} ways into the last third` : 'Ways into the last third against them')}<figcaption><b>${w === 'us' ? esc(team) : 'Against them'}</b>${w === 'us' ? '' : ', seen from the attack'}</figcaption></figure>`,
    )
    .join('');
  $('parts').innerHTML = partSheet(
    Array.from({ length: 6 }, (_, i) => ({
      us: games.reduce((t, g) => t + g.us.parts[i].xg, 0),
      them: games.reduce((t, g) => t + g.them.parts[i].xg, 0),
    })),
    'Expected goals by quarter of an hour',
  );

  // Per 90 minutes leaves the two counting columns as they are.
  const value = (p, [label, f]) => {
      const v = f(p) ?? null;
      return v === null || per === 'total' || ['Games', 'Min'].includes(label) ? v : (v / p.minutes) * 90;
    },
    places = ([label, , d]) => (per === 'total' || ['Games', 'Min'].includes(label) ? d : 2),
    cols = COLUMNS.filter(([, f]) => crew.some((p) => f(p) !== undefined));
  $('crew').innerHTML =
    `<thead><tr><th scope="col" class="left">Player</th>${cols.map(([label, , , help]) => `<th scope="col" title="${help}">${label}</th>`).join('')}</tr></thead><tbody>${crew
      .map(
        (p) =>
          `<tr><th scope="row"><small>${p.number ?? ''}</small>${esc(p.short)}</th>${cols.map((c) => `<td>${put(value(p, c), places(c))}</td>`).join('')}</tr>`,
      )
      .join('')}</tbody>`;
  // The goalkeepers, each over all their matches. The example is an open tournament, where goalkeepers are left out.
  const guards = new Map();
  if (!SAMPLE)
    for (const g of games)
      if (!g.m.match.lacks?.includes('target'))
        for (const k of keepers(g.m, g.data, g.s)) guards.set(k.name, [...(guards.get(k.name) ?? []), k]);
  const guarded = [...guards.values()].map(together).sort((a, b) => b.minutes - a.minutes);
  $('keepers').innerHTML = guarded.map((k) => keeperPanel(k)).join('');
  $('keepers').hidden = !guarded.length;
  $('save').onclick = () =>
    save(
      `${team}, ${n} matches.csv`,
      toCSV([
        [
          'Date',
          'Against',
          'Where',
          'Goals',
          'Goals against',
          'xG',
          'xG against',
          'Shots',
          'Shots against',
          'Possession %',
          'Passes per challenge',
          'Into the box',
          'Into the box against',
        ],
        ...games.map((g) => [
          g.match.date ?? '',
          g.against,
          g.s,
          ...score(g),
          ...[g.us.xg, g.them.xg].map((v) => Number(v.toFixed(2))),
          g.us.shots,
          g.them.shots,
          Math.round(g.us.possession * 100),
          g.us.ppda === null ? null : Number(g.us.ppda.toFixed(1)),
          g.us.boxed,
          g.them.boxed,
        ]),
        [],
        ['Player', 'Number', ...cols.map(([label]) => label)],
        ...crew.map((p) => [p.name, p.number ?? null, ...cols.map(([, f, d]) => Number((f(p) ?? 0).toFixed(d)))]),
        ...(guarded.length ? [[], ...keeperTable(guarded)] : []),
      ]),
    );
}
