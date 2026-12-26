// Your own match: open a file, settle what the page could not guess, and keep the match in this browser.
import { $, getJSON, replayURL, sorry } from './site.js';
import { day, esc } from './views.js';
import {
  COLUMNS,
  FileProblem,
  KINDS,
  SCALES,
  WAYS,
  clean,
  fromTable,
  guessTable,
  readFile,
  wordsOf,
} from './matchfile.js';
import { unpackMatch } from './engine.js';
import { measure } from './measure.js';
import { openDanger } from './danger.js';
import { openXG } from './xg.js';
import { shotSheet } from './draw.js';
import { all, drop, put } from './locker.js';
import { save } from './csv.js';

const [danger, models] = await Promise.all([
    getJSON('data/danger.json').catch(() => null),
    getJSON('data/xg.json').catch(() => null),
  ]),
  options = (list, on) =>
    list
      .map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(on) ? ' selected' : ''}>${esc(t)}</option>`)
      .join('');
let read = null, // what the file held: { from, match, events } or { table, plan }
  made = null; // the finished match

const say = (text, bad = false) => {
  $('fileSaid').textContent = text;
  $('fileSaid').classList.toggle('bad', bad);
};
/** Runs something that can fail on a strange file, and says what to do about it. */
function attempt(f) {
  try {
    return f();
  } catch (e) {
    say(
      e instanceof FileProblem ? e.message : 'This file could not be read. It may be damaged, or not a match file.',
      true,
    );
    return null;
  }
}

// ---------- The matches already here ----------
async function shelf() {
  const [done, open] = await Promise.all([all('matches'), all('tags')]).catch(() => [[], []]);
  $('shelf').hidden = !done.length && !open.length;
  $('saveAll').hidden = done.length < 2;
  // Two matches of one team can be added up.
  const often = new Map();
  for (const r of done)
    for (const s of ['homeShort', 'awayShort']) often.set(r.file.match[s], (often.get(r.file.match[s]) ?? 0) + 1);
  const [team, n] = [...often].sort((a, b) => b[1] - a[1])[0] ?? [];
  $('addUp').hidden = !(n > 1);
  if (n > 1) {
    $('addUp').href = `/analysis/your-team/?team=${encodeURIComponent(team)}`;
    $('addUp').textContent = `${team}: all ${n} matches together`;
  }
  const line = (r, m, what, links) =>
    `<li data-id="${esc(String(r.id))}" data-kind="${what}"><div><b>${esc(m.home)} ${m.score ? m.score.map(Number).join('–') : 'v'} ${esc(m.away)}</b><small>${[m.date && day(m.date), m.competition && esc(m.competition), what === 'tags' ? `${Number(m.count)} touches tagged so far` : ''].filter(Boolean).join(', ') || `Saved ${day(new Date(r.saved).toISOString().slice(0, 10))}`}</small></div><p>${links}<button type="button" class="textlink" data-act="drop">Delete</button></p></li>`;
  $('shelfList').innerHTML = [
    ...open.map((r) =>
      line(
        r,
        { ...r.desk, count: r.desk.tags.length },
        'tags',
        `<a class="button" href="/analysis/tag/?desk=${encodeURIComponent(r.id)}">Go on tagging</a>`,
      ),
    ),
    ...done
      .sort((a, b) => b.saved - a.saved)
      .map((r) => {
        const m = r.file.match;
        return line(
          r,
          {
            home: m.homeShort,
            away: m.awayShort,
            score: [m.homeScore, m.awayScore],
            date: m.date,
            competition: m.competition,
          },
          'matches',
          `<a class="button" href="/analysis/match/?game=${encodeURIComponent(r.id)}">Report</a><a class="button" href="${replayURL(r.id)}">Replay</a><button type="button" data-act="save">Save as a file</button>`,
        );
      }),
  ].join('');
}
$('saveAll').onclick = async () => {
  const matches = (await all('matches')).map((r) => r.file);
  save('Every Touch, my matches.json', JSON.stringify({ matches }), 'application/json');
};
$('shelfList').onclick = async (e) => {
  const act = e.target.dataset.act,
    li = e.target.closest('li');
  if (!act) return;
  const { id, kind } = li.dataset;
  if (act === 'save') {
    const r = (await all('matches')).find((x) => x.id === id);
    if (r)
      save(
        `${r.file.match.homeShort} ${r.file.match.homeScore}-${r.file.match.awayScore} ${r.file.match.awayShort}.json`,
        JSON.stringify(r.file),
        'application/json',
      );
    return;
  }
  // Deleting takes two presses, because there is no other copy.
  if (e.target.dataset.sure) {
    await drop(kind, id);
    await shelf();
    return;
  }
  e.target.dataset.sure = '1';
  e.target.textContent = 'Delete for good?';
  setTimeout(() => {
    delete e.target.dataset.sure;
    e.target.textContent = 'Delete';
  }, 4000);
};

// ---------- Opening a file ----------
const about = () => ({
  date: $('date').value,
  competition: $('competition').value,
  colors: [$('colorHome').value, $('colorAway').value],
});
async function take(files) {
  made = read = null;
  $('check').hidden = true;
  if (!files.length) return;
  say('Reading…');
  await new Promise((done) => setTimeout(done, 30)); // lets the line above show before the work starts
  const parts = [];
  for (const f of files.slice(0, 60)) {
    if (/\.(xlsx?|numbers|pdf|zip|mp4|mov)$/i.test(f.name)) {
      say(
        `${clean(f.name)} is not a table or JSON file. In a spreadsheet, use “Save as” or “Download” and choose CSV.`,
        true,
      );
      return;
    }
    if (f.size > 90e6) {
      say('This file is larger than 90 MB. One match is far smaller, so it may hold a whole season.', true);
      return;
    }
    parts.push(await f.text());
  }
  // StatsBomb sends a match as two files. The lineups are read first, so the events can use them.
  const opened = [];
  for (const text of parts) {
    const got = attempt(() => readFile(text));
    if (!got) return;
    opened.push({ ...got, text });
  }
  const lineups = opened.find((o) => o.lineups)?.lineups;
  let main = opened.find((o) => o.match || o.table);
  if (main?.events && lineups) main = { ...attempt(() => readFile(main.text, { lineups })), text: main.text };
  // Several matches at once, or everything saved earlier: kept straight away, because there is nothing to ask.
  const ready = opened.flatMap((o) => o.many ?? (o.match ? [o.match] : []));
  if (ready.length > 1 || opened.some((o) => o.many)) {
    try {
      for (const m of ready) await put('matches', { id: m.match.id, file: m });
      const left = opened.filter((o) => o.table).length;
      say(
        `${ready.length} ${ready.length === 1 ? 'match' : 'matches'} kept.${left ? ` ${left} ${left === 1 ? 'table needs' : 'tables need'} a look first. Open ${left === 1 ? 'it' : 'them'} one at a time.` : ''}`,
      );
      await shelf();
    } catch {
      say('This browser would not keep the matches. A private window often cannot. Try a normal window.', true);
    }
    return;
  }
  if (!main) {
    say('These are only the lineups. Choose the events file as well, both at once.', true);
    return;
  }
  read = main.table ? { table: main.table, plan: guessTable(main.table) } : { ...main, lineups };
  if (read.match) {
    [$('nameHome').value, $('nameAway').value] = [read.match.match.homeShort, read.match.match.awayShort];
    $('date').value = read.match.match.date ?? '';
    $('competition').value = read.match.match.competition ?? '';
    if (read.from === 'Every Touch') [$('colorHome').value, $('colorAway').value] = read.match.match.colors;
  }
  $('columns').hidden = !read.table;
  $('named').hidden = Boolean(read.table);
  if (read.table) askColumns();
  $('check').hidden = false;
  look();
  $('check').scrollIntoView({
    block: 'start',
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}
/** The questions about a table, each with the page's own guess filled in. */
function askColumns() {
  const { table, plan } = read,
    list = [['', 'Not in this table'], ...table.head.map((t, i) => [i, t])];
  $('cols').innerHTML = COLUMNS.map(
    ([k, label, must]) =>
      `<label><span>${label}${must ? '' : ' <small>if there is one</small>'}</span><select data-col="${k}">${options(list, plan.col[k] ?? '')}</select></label>`,
  ).join('');
  askTeams();
  $('scale').innerHTML = options(SCALES, plan.scale);
  $('way').innerHTML = options(WAYS, plan.way);
  $('flip').checked = plan.flip;
  askWords();
}
function askTeams() {
  const { plan } = read;
  $('teamHome').innerHTML = options(
    plan.teams.map((t) => [t, t]),
    plan.home,
  );
  $('teamAway').innerHTML = options(
    plan.teams.map((t) => [t, t]),
    plan.away,
  );
}
function askWords() {
  const words = wordsOf(read.table, read.plan).slice(0, 60);
  $('words').innerHTML = words
    .map(
      (w) =>
        `<label><span>${esc(w.word)} <small>${w.n}</small></span><select data-word="${esc(w.word)}">${options(KINDS, w.kind)}</select></label>`,
    )
    .join('');
}
/** Reads the match again with the choices as they are, and shows what came out. */
function look() {
  made = attempt(() => {
    if (read.table) return fromTable(read.table, read.plan, about());
    const m = read.match;
    return {
      ...m,
      match: {
        ...m.match,
        ...about(),
        date: about().date || null,
        competition: clean(about().competition, 80) || null,
        homeShort: clean($('nameHome').value) || 'Home',
        awayShort: clean($('nameAway').value) || 'Away',
      },
    };
  });
  $('keep').disabled = !made;
  $('seen').hidden = !made;
  if (!made) return;
  const data = unpackMatch(made),
    m = measure(data, openDanger(danger), openXG(models, 'own')),
    { match } = made,
    n = (s, what) => `${m.team[s][what]}`;
  say(
    `${read.from ? `${read.from} file. ` : ''}${data.actions.length.toLocaleString('en-US')} actions by ${made.players.length} players.`,
  );
  $('seenScore').textContent = `${match.homeShort} ${match.homeScore}–${match.awayScore} ${match.awayShort}`;
  $('seenNote').textContent =
    `${n('home', 'passes')} and ${n('away', 'passes')} passes, ${n('home', 'shots')} and ${n('away', 'shots')} shots. Is that right? If the shots are at the wrong end or the wrong side, change the direction${read.table ? ' below' : ''}.`;
  $('seenShots').innerHTML = ['home', 'away']
    .map(
      (s) =>
        `<figure class="${s}">${shotSheet(
          m.shots.filter((q) => q.side === s),
          `Shots by ${match[`${s}Short`]}`,
        )}<figcaption>${esc(match[`${s}Short`])}</figcaption></figure>`,
    )
    .join('');
  $('seenShots').style.setProperty('--home', match.colors[0]);
  $('seenShots').style.setProperty('--away', match.colors[1]);
}
$('columns').onchange = (e) => {
  const { col, word } = e.target.dataset,
    { plan } = read;
  if (col) {
    if (e.target.value === '') delete plan.col[col];
    else plan.col[col] = Number(e.target.value);
    if (col === 'team') {
      const fresh = guessTable({ head: read.table.head, rows: read.table.rows }),
        i = plan.col.team;
      plan.teams =
        i === undefined ? [] : [...new Set(read.table.rows.map((r) => clean(r[i])).filter(Boolean))].slice(0, 40);
      [plan.home, plan.away] = [plan.teams[0] ?? '', plan.teams[1] ?? ''];
      plan.scale = fresh.scale;
      askTeams();
    }
    if (col === 'action' || col === 'detail') askWords();
  } else if (word !== undefined) plan.kinds[word] = e.target.value;
  else if (e.target.id === 'scale') plan.scale = e.target.value;
  else if (e.target.id === 'way') plan.way = e.target.value;
  else if (e.target.id === 'flip') plan.flip = e.target.checked;
  else if (e.target.id === 'teamHome') plan.home = e.target.value;
  else if (e.target.id === 'teamAway') plan.away = e.target.value;
  look();
};
for (const id of ['nameHome', 'nameAway', 'date', 'competition', 'colorHome', 'colorAway'])
  $(id).onchange = () => read && look();
$('swap').onclick = () => {
  if (read.table) {
    [read.plan.home, read.plan.away] = [read.plan.away, read.plan.home];
    askTeams();
  } else if (read.events || read.from === 'Wyscout') {
    const again = attempt(() => readFile(read.text, { swap: !read.swap, lineups: read.lineups }));
    if (!again) return;
    Object.assign(read, again, { swap: !read.swap });
    [$('nameHome').value, $('nameAway').value] = [$('nameAway').value, $('nameHome').value];
  }
  [$('colorHome').value, $('colorAway').value] = [$('colorAway').value, $('colorHome').value];
  look();
};
document.querySelector('form.asks, form.asksbox').addEventListener('submit', (e) => e.preventDefault()); // Enter in a box must not reload the page
$('keep').onclick = async () => {
  if (!made) return;
  $('keep').disabled = true;
  try {
    await put('matches', { id: made.match.id, file: made });
    location.href = `/analysis/match/?game=${made.match.id}`;
  } catch {
    say('This browser would not keep the match. A private window often cannot. Try a normal window.', true);
    $('keep').disabled = false;
  }
};
$('file').onchange = () => take([...$('file').files]);
const zone = $('zone');
for (const kind of ['dragenter', 'dragover'])
  zone.addEventListener(kind, (e) => {
    e.preventDefault();
    zone.classList.add('over');
  });
for (const kind of ['dragleave', 'drop']) zone.addEventListener(kind, () => zone.classList.remove('over'));
zone.addEventListener('drop', (e) => {
  e.preventDefault();
  take([...e.dataTransfer.files]);
});
const sample = new URL('data/scout/sample.csv', import.meta.url);
$('sampleFile').href = sample;
$('sample').onclick = async () => {
  try {
    const r = await fetch(sample);
    if (!r.ok) throw new Error();
    await take([new File([await r.text()], 'sample.csv')]);
    $('date').value = '2018-07-15';
    $('competition').value = 'World Cup final';
    // France were the home side on paper. A table cannot say so.
    if (read?.plan.home !== 'France') $('swap').click();
    $('colorHome').value = '#1f3a7a';
    $('colorAway').value = '#d8232a';
    look();
  } catch {
    say('The sample did not load. Check your connection and try again.', true);
  }
};
if (!danger || !models) sorry($('zone'));
await shelf();
