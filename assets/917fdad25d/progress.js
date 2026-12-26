// Your progress: the kicks a visitor kept, day by day. Everything comes from this browser and stays in it.
import { $, getJSON } from './site.js';
import { day, esc } from './views.js';
import { KINDS } from './kickfit.js';
import { cloud, INK, rule, text } from './cloud.js';
import { save as download, toCSV } from './csv.js';
import { dayOf } from './filmday.js';
import { openCard } from './kickcard.js';
import {
  ENOUGH,
  FOLLOW,
  GAIN,
  KEEP,
  MOST,
  bestOf,
  changeOf,
  copyOf,
  daysOf,
  example,
  gravityOf,
  load,
  merge,
  readCopy,
  spinOf,
  store,
  valueOf,
} from './kicklog.js';

const nb = '\u00a0',
  FIRST = 15, // rows before “Show all”
  near = (n, d = 0) => n.toFixed(d),
  more = (v, d) => near(Math.max(v, 10 ** -d), d), // never "± 0"
  pros = getJSON('data/physics/kicks.json').catch(() => null),
  shown = []; // the kicks behind the dots; the chart keeps hold of this very list
let kept = load(),
  trial = null, // the made-up kicks, while they are looked at
  key = 'speed',
  band = null,
  gone = null, // the kick that was deleted last, so it can come back
  all = false; // the whole table, not only its first rows
const list = () => trial ?? kept,
  named = (iso, long = true) =>
    day(iso, {
      month: long ? 'long' : 'short',
      day: 'numeric',
      ...(new Set(list().map((k) => k.when.slice(0, 4))).size > 1 ? { year: 'numeric' } : {}),
    }),
  plus = ([v, e], d) => `${near(v, d)} ± ${more(e, d)}`,
  withUnit = (v, { d, unit }) => `${plus(v, d)}${nb}${unit}`;

/* ---------- What the kicks say ---------- */
const WORDS = {
  speed: (n, up) => ['were', `${n}${nb}km/h ${up ? 'faster' : 'slower'}`],
  far: (n, up) => ['went', `${n}${nb}m ${up ? 'farther' : 'less far'}`],
  spin: (n, up) => ['had', `${n}${nb}turns/s ${up ? 'more' : 'less'} spin`],
};
function verdict() {
  if (key === 'g') {
    const g = gravityOf(list());
    return g
      ? `Your ${g.n} throws together put gravity at <b>${near(g.middle, 2)}${nb}m/s²</b>. The lowest said ${near(g.low, 2)} and the highest ${near(g.high, 2)}.`
      : `Keep at least ${ENOUGH} throws, and this page puts them together into one number for gravity.`;
  }
  if (key === 'spin' && !list().some((k) => valueOf(k, 'spin')))
    return 'No kick here has its spin measured. Stick a strip of dark tape on the ball, and mark it when you measure the kick.';
  const c = changeOf(list(), key);
  if (!c)
    return `Keep at least ${ENOUGH} kicks on each of 2 days, and this page tells you whether you changed. More kicks a day make the answer sharper.`;
  const { d } = FOLLOW[key],
    size = near(Math.abs(c.by), d),
    [a, b] = [named(c.from.day), named(c.to.day)],
    from = `This compares the average of ${c.from.kicks.length} kicks with the average of ${c.to.kicks.length}.`;
  if (c.sure) {
    const [verb, what] = WORDS[key](`${size} ± ${more(c.give, d)}`, c.by > 0);
    return `Your kicks on ${b} ${verb} <b>${what}</b> than on ${a}. ${from}`;
  }
  if (Number(size) === 0)
    return `Your kicks on ${b} were about the same as on ${a}, give or take ${more(c.give, d)}${nb}${FOLLOW[key].unit}. ${from}`;
  return `Your kicks on ${b} ${WORDS[key](size, c.by > 0).join(' ')} than on ${a}, but the doubt is ± ${more(c.give, d)}, so it is too close to call. ${from}`;
}
function best() {
  const cell = (name, k, none) => {
      const b = bestOf(list(), k);
      return `<div><dt>${name}</dt><dd>${b ? withUnit(b.v, FOLLOW[k]) : '–'}</dd><dd class="why">${b ? `${esc(b.k.name)}, ${named(b.k.when)}` : none}</dd></div>`;
    },
    days = new Set(list().map((k) => k.when)).size;
  $('best').innerHTML =
    cell('Fastest', 'speed', 'No kick yet') +
    cell('Longest carry, worked out', 'far', 'No kick yet') +
    cell('Most spin, from tape', 'spin', 'No tape on the ball yet') +
    `<div><dt>Kept</dt><dd>${list().length}</dd><dd class="why">${days === 1 ? 'On 1 day' : `On ${days} days`}</dd></div>`;
}

/* ---------- The chart ---------- */
/** Round steps for the lines across: about five of them. */
function steps(lo, hi) {
  const rough = (hi - lo) / 5,
    ten = 10 ** Math.floor(Math.log10(rough)),
    s = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough);
  return Array.from({ length: Math.floor(hi / s) - Math.ceil(lo / s) + 1 }, (_, i) => (Math.ceil(lo / s) + i) * s);
}
const chart = cloud(
  'kickChart',
  'kickTip',
  shown,
  (ctx, w, h) => {
    const days = daysOf(list(), key),
      { d } = FOLLOW[key],
      L = 46,
      R = w - 12,
      top = 6,
      low = h - 34,
      line = key === 'g' ? 9.8 : null,
      range = key === 'speed' && band ? band : [],
      ends = [...days.flatMap((x) => x.kicks.flatMap(({ v: [v, e] }) => [v - e, v + e])), ...range];
    shown.length = 0;
    if (!days.length) return [];
    if (line) ends.push(line - 0.1, line + 0.1);
    let [lo, hi] = [Math.min(...ends), Math.max(...ends)];
    const room = Math.max((hi - lo) * 0.06, 10 ** -d);
    lo = Math.max(0, lo - room);
    hi += room;
    const Y = (v) => low - ((v - lo) / (hi - lo)) * (low - top),
      wide = (R - L) / days.length,
      ticks = steps(lo, hi),
      places = Math.max(0, -Math.floor(Math.log10((ticks[1] ?? ticks[0] + 1) - ticks[0]) + 1e-9));
    if (range.length) {
      ctx.fillStyle = '#edf2f712';
      ctx.fillRect(L, Y(range[1]), R - L, Y(range[0]) - Y(range[1]));
    }
    for (const t of ticks) {
      rule(ctx, L, Y(t), R, Y(t));
      text(ctx, near(t, places), L - 8, Y(t) + 4, 'right');
    }
    if (line) {
      ctx.setLineDash([5, 5]);
      rule(ctx, L, Y(line), R, Y(line), INK, 1.5);
      ctx.setLineDash([]);
    }
    rule(ctx, L, low, R, low, '#4a5d70');
    // Day names, as many as fit side by side.
    const names = days.map((x) => named(x.day, false)),
      each = Math.ceil((Math.max(...names.map((n) => ctx.measureText(n).width)) + 14) / wide),
      X = (i, j, n) => L + wide * (i + 0.5) + (n > 1 ? (j / (n - 1) - 0.5) * Math.min(wide * 0.62, n * 16) : 0),
      dots = [];
    days.forEach((x, i) => {
      if ((days.length - 1 - i) % each === 0) text(ctx, names[i], L + wide * (i + 0.5), h - 12);
      x.kicks.forEach(({ i: k, v: [v, e] }, j) => {
        const at = X(i, j, x.kicks.length);
        rule(ctx, at, Y(v - e), at, Y(v + e), '#4fd39a55', 1.5);
        dots.push({ k: shown.length, x: at, y: Y(v) });
        shown.push(list()[k]);
      });
    });
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    days.forEach((x, i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, L + wide * (i + 0.5), Y(x.average)));
    ctx.stroke();
    for (const [i, x] of days.entries()) {
      const at = L + wide * (i + 0.5),
        half = Math.min(11, wide * 0.3);
      rule(ctx, at - half, Y(x.average), at + half, Y(x.average), INK, 3);
    }
    return dots;
  },
  (k) => `${k.name}, ${named(k.when)}: ${withUnit(valueOf(k, key), FOLLOW[key])}.`,
  null,
  0.95,
);

/* ---------- The table ---------- */
function rows() {
  const cell = (k, f, by = 1, d = 0) => (k.is[f] ? plus([k.is[f][0] * by, k.is[f][1] * by], d) : '–'),
    turns = (k) => {
      const s = k.kind === 'kick' && spinOf(k);
      return !s
        ? cell(k, 'spin', 1, 1)
        : s.tape
          ? plus([s.turns, s.give], 1)
          : s.turns
            ? `about ${near(s.turns)}`
            : 'none';
    },
    own = !trial,
    most = all ? Infinity : FIRST;
  $('kicks').classList.toggle('nothrow', !list().some((k) => k.kind === 'throw'));
  $('all').hidden = list().length <= most;
  $('all').textContent = `Show all ${list().length}`;
  $('rows').innerHTML = list()
    .map((k, i) => [k, i])
    .sort(([a, i], [b, j]) => (a.when === b.when ? j - i : a.when < b.when ? 1 : -1))
    .slice(0, most)
    .map(
      ([k, i]) =>
        `<tr><th scope="row">${esc(k.name)}</th><td>${named(k.when, false)}</td><td>${cell(k, 'speed', 3.6, 0)}</td><td>${cell(k, 'up')}</td><td>${turns(k)}</td><td>${cell(k, 'far')}</td><td>${cell(k, 'cd', 1, 2)}</td><td>${cell(k, 'g', 1, 2)}</td>${own ? `<td class="does"><button type="button" class="textlink" data-pic="${i}" aria-label="Picture of ${esc(k.name)}">Picture</button><button type="button" class="textlink" data-drop="${i}" aria-label="Delete ${esc(k.name)}">Delete</button></td>` : '<td></td>'}</tr>`,
    )
    .join('');
}
function show() {
  const some = list().length > 0;
  $('none').hidden = some;
  $('kickLog').hidden = !some;
  $('trialNote').hidden = !trial;
  $('files').hidden = !!trial;
  if (!some) return;
  $('chartName').textContent = FOLLOW[key].name;
  $('chartUnit').textContent = `${FOLLOW[key].unit}, every kick with its ±`;
  if (key === 'g') $('chartUnit').textContent = 'm/s², every throw with its ±';
  $('verdict').innerHTML = verdict();
  const any = list().some((k) => valueOf(k, key));
  $('kickChart').hidden = $('kickTip').hidden = $('kickKeys').hidden = !any;
  $('bandKey').hidden = !(key === 'speed' && band);
  $('bookKey').hidden = key !== 'g';
  $('kickChart').setAttribute(
    'aria-label',
    `${FOLLOW[key].name} by day. ${daysOf(list(), key)
      .map((x) => `${named(x.day)}: average ${near(x.average, FOLLOW[key].d)} from ${x.kicks.length}`)
      .join('. ')}. Every number is in the table below.`,
  );
  chart.draw();
  best();
  rows();
}
for (const k of Object.keys(FOLLOW))
  $(`see-${k}`).onchange = () => {
    key = k;
    show();
  };
const says = (s, undo = false) => {
  $('fileSays').textContent = s;
  $('undo').hidden = !undo;
};
function change(next, words, undo) {
  kept = next;
  const done = store(kept);
  show();
  says(done ? words : `${words} This browser does not let the page keep it, so save a copy before you leave.`, undo);
}
$('rows').onclick = async (e) => {
  const { pic, drop } = e.target.dataset;
  if (pic !== undefined) {
    const p = await pros;
    openCard(kept[pic], { pros: p && { speed: p.sum.speed, n: p.all.length } });
  } else if (drop !== undefined) {
    gone = { k: kept[drop], i: Number(drop) };
    change(
      kept.filter((_, i) => i !== gone.i),
      `Deleted ${gone.k.name}.`,
      true,
    );
    $('noneUndo').hidden = !!kept.length;
    (kept.length ? $('undo') : $('noneUndo')).focus();
  }
};
$('undo').onclick = $('noneUndo').onclick = () => {
  if (!gone) return;
  const back = [...kept];
  back.splice(gone.i, 0, gone.k);
  const { name } = gone.k;
  gone = null;
  $('noneUndo').hidden = true;
  change(back, `${name} is back.`);
  $('copy').focus();
};

$('all').onclick = () => {
  const at = $('rows').children.length;
  all = true;
  rows();
  $('rows').children[at]?.querySelector('button')?.focus();
};

/* ---------- The example ---------- */
$('see').onclick = () => {
  trial = example();
  show();
  $('trialEnd').focus();
};
$('trialEnd').onclick = () => {
  trial = null;
  show();
  if (!kept.length) $('see').focus();
};
$('trialGain').textContent = `${GAIN}${nb}km/h`;

/* ---------- Files ---------- */
$('copy').onclick = () => {
  const today = dayOf(new Date());
  download(`my kicks ${today}.json`, copyOf(kept, today), 'application/json');
  says('Saved with your downloads. Open it here on another device, or after this browser has forgotten.');
};
$('copyFile').onchange = $('copyFirst').onchange = async (e) => {
  const [f] = e.target.files;
  e.target.value = '';
  if (!f) return;
  const more = f.size < 3e7 ? readCopy(await f.text().catch(() => '')) : [];
  if (!more.length) {
    const no = 'There are no kicks in that file. Choose one that was made with “Save a copy”.';
    $('noneSays').textContent = no;
    return says(no);
  }
  const { list: both, added, twice, left } = merge(kept, more);
  $('noneSays').textContent = '';
  change(
    both,
    `${added} ${added === 1 ? 'kick' : 'kicks'} added.${twice ? ` ${twice} ${twice === 1 ? 'was' : 'were'} here already.` : ''}${left ? ` ${left} did not fit: this page holds ${MOST}.` : ''}`,
  );
};
$('saveTable').onclick = () => {
  const cols = [
    ['speed', 'Speed (m/s)'],
    ['up', 'Angle (degrees)'],
    ['spin', 'Spin from tape (turns/s)'],
    ['lift', 'Lift number'],
    ['cd', 'Drag number'],
    ['g', 'Gravity (m/s2)'],
    ['far', 'Carry, estimated (m)'],
  ];
  download(
    'my kicks.csv',
    toCSV([
      [
        'Name',
        'What',
        'Filmed on',
        ...cols.flatMap(([, c]) => [c, 'plus or minus']),
        'Usual miss (m)',
        'Dots',
        'Seconds',
      ],
      ...kept.map((k) => [
        k.name,
        KINDS[k.kind].name,
        k.when,
        ...cols.flatMap(([c]) => k.is[c] ?? [null, null]),
        k.miss,
        k.n,
        k.time,
      ]),
    ]),
  );
};
$('dotsTable').onclick = () =>
  download(
    'dots of my kicks.csv',
    toCSV([
      ['Name', 'Filmed on', 'Seconds', 'Along (m)', 'Height (m)'],
      ...kept.flatMap((k) => k.dots.map((d) => [k.name, k.when, ...d])),
    ]),
  );
// A kick that is kept in another tab shows up here too.
addEventListener('storage', (e) => {
  if (e.key !== KEEP && e.key !== null) return;
  kept = load();
  show();
});
pros.then((p) => {
  if (!p) return;
  band = [p.sum.speed[0] * 3.6, p.sum.speed[2] * 3.6];
  show();
});
show();
