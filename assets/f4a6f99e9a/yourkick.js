// Your kick: measures a kick or a throw from a visitor's own film. The film is read here, picture by picture, and never leaves the device.
import { $, getJSON } from './site.js';
import { esc } from './views.js';
import { change, centre, flight, follow, light, middle, restless, rounds } from './balltrack.js';
import { BALL, TURN, magnus, spinFor } from './physics.js';
import { KINDS, measure, model, slowed, tidy } from './kickfit.js';
import { dragCloud } from './cloud.js';
import { save as download, toCSV } from './csv.js';

const film = $('film'),
  over = $('over'),
  ctx = over.getContext('2d'),
  MOST = 1920, // pixels across that are looked at
  KEEP = 'every-touch-kicks',
  near = (n, d = 0) => n.toFixed(d),
  nb = '\u00a0',
  kmh = (v) => v * 3.6,
  pros = getJSON('data/physics/kicks.json').catch(() => null);
let S = null, // everything about the film that is open
  mode = 'none', // what a press on the picture means: 'length', 'ball', 'dot' or 'none'
  cross = null, // where the pointer is, in the picture's own pixels
  busy = false,
  playing = false;

/* ---------- The film, picture by picture ---------- */
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)),
  frames = 'requestVideoFrameCallback' in film;
/**
 * Moves the film to a picture and waits until it is really there. Gives the picture's own time.
 * Browsers may announce the last picture once more, so only the one that was asked for counts. A phone does not keep perfect time either: when one picture
 * lasts longer than usual nothing new is announced, and the time of the picture that is still there is given back.
 */
let shown = 0;
async function seek(k) {
  for (;;) {
    // A page that is out of sight gets no new pictures, so it waits until it is looked at again.
    while (document.hidden) {
      said('Waiting. This page has to stay in front while it measures.');
      await new Promise((ok) => document.addEventListener('visibilitychange', ok, { once: true }));
    }
    const t = await jump(k);
    if (!document.hidden) return t;
  }
}
function jump(k) {
  const t = (k + 0.5) / S.fps;
  return new Promise((ok) => {
    let done = false;
    const end = (time) => {
        if (done) return;
        done = true;
        film.removeEventListener('seeked', seeked);
        ok(time);
      },
      seeked = () => setTimeout(() => end(frames ? shown : k / S.fps), frames ? 160 : 0),
      seen = (_, m) => {
        if (done) return;
        shown = m.mediaTime;
        if (Math.abs(m.mediaTime + 0.5 / S.fps - t) < 0.8 / S.fps) end(shown);
        else film.requestVideoFrameCallback(seen);
      };
    if (frames) film.requestVideoFrameCallback(seen);
    film.addEventListener('seeked', seeked);
    film.currentTime = t;
  });
}
async function show(k) {
  S.k = Math.max(0, Math.min(S.n - 1, k));
  S.t = await seek(S.k);
  draw();
}
/** Pictures a second, from a short, slow play. */
async function rate() {
  if (!frames) return 30;
  const times = [];
  film.playbackRate = 0.25;
  let on = true;
  const next = (_, m) => {
    times.push(m.mediaTime);
    if (on) film.requestVideoFrameCallback(next);
  };
  film.requestVideoFrameCallback(next);
  await film.play().catch(() => {});
  for (let i = 0; i < 30 && times.length < 14; i++) await sleep(60);
  on = false;
  film.pause();
  film.playbackRate = 1;
  const steps = times
    .slice(1)
    .map((t, i) => t - times[i])
    .filter((d) => d > 0.0005)
    .sort((a, b) => a - b);
  if (!steps.length) return 30;
  const fps = 1 / steps[Math.floor(steps.length * 0.3)],
    known = [24, 25, 30, 48, 50, 60, 90, 100, 120, 240, 480].find((f) => Math.abs(f / fps - 1) < 0.03);
  return known && Math.abs(known / fps - 1) < 0.004 ? known : fps;
}
const HINT = {
    length: 'Press one end of a length you know, then the other.',
    ball: 'Go to where the ball is clear of the foot, then press the ball.',
    dots: 'White: where the ball was found. Green: the path that fits best.',
  },
  /** The line under the film: what just happened, or else what to do. */
  said = (words) => {
    $('said').textContent = words || HINT[S?.step] || nb;
  };
let address = null; // of the visitor's own film, given back when another one is opened
async function open(src, name, example = null) {
  if (playing) pause();
  busy = true;
  lock();
  S = null;
  $('noFilm').hidden = $('guide').hidden = true;
  $('stage').hidden = $('bar').hidden = $('steps').hidden = false;
  $('result').hidden = $('more').hidden = true;
  said('Opening the film…');
  try {
    await new Promise((ok, no) => {
      film.onloadedmetadata = ok;
      film.onerror = no;
      film.src = src;
      film.load();
    });
    // An iPhone keeps the first picture back until the film has played for a moment.
    for (let i = 0; film.readyState < 2; i++) {
      if (i === 5) await film.play().catch(() => {});
      if (i > 80 || film.error) throw new Error('no picture');
      await sleep(60);
    }
    film.pause();
    if (!film.videoWidth || !Number.isFinite(film.duration)) throw new Error('no picture');
  } catch {
    film.removeAttribute('src');
    busy = false;
    $('noFilm').hidden = $('guide').hidden = false;
    $('stage').hidden = $('bar').hidden = $('steps').hidden = true;
    said('This browser cannot play that file. Safari plays the films an iPhone makes. Everywhere else, MP4 works.');
    return false;
  }
  const small = Math.min(1, MOST / Math.max(film.videoWidth, film.videoHeight)),
    fps = example?.hz ?? (await rate());
  S = {
    name,
    example,
    fps,
    n: Math.max(1, Math.floor(film.duration * fps + 0.01)),
    W: Math.round(film.videoWidth * small),
    H: Math.round(film.videoHeight * small),
    slow: 1,
    marks: [],
    dots: [],
    spin: { a: null, b: null },
    kind: 'kick',
    answer: null,
    k: 0,
    t: 0,
  };
  $('stage').style.aspectRatio = `${S.W} / ${S.H}`;
  $('stage').style.setProperty('--shape', S.W / S.H);
  $('filmName').textContent = name;
  $('fps').value = near(fps, fps % 1 ? 2 : 0);
  $('slow').value = '1';
  $('when').max = S.n - 1;
  busy = false;
  await show(0);
  step('length');
  return true;
}
$('filmFile').onchange = $('filmAgain').onchange = (e) => {
  const [f] = e.target.files;
  if (f) {
    const old = address;
    address = URL.createObjectURL(f);
    open(address, f.name);
    if (old) URL.revokeObjectURL(old);
  }
  e.target.value = '';
};

/* ---------- The steps ---------- */
const STEPS = ['length', 'ball', 'dots', 'spin'];
/** Opens a step. A step that is done keeps a line saying what was found. */
function step(name) {
  S.step = name;
  mode = name === 'length' || name === 'ball' ? name : 'none';
  if (name === 'length' && S.marks.length === 2) S.marks = [];
  for (const s of STEPS) {
    const li = $(`${s}Step`),
      open = s === name || (name === 'dots' && s === 'spin');
    li.dataset.is = open ? 'open' : done(s) ? 'done' : 'later';
    li.querySelector('.body').hidden = !open;
  }
  $('lengthDone').textContent = done('length') ? `${near(S.length, S.length % 1 ? 2 : 0)}${nb}m marked` : '';
  $('ballDone').textContent = done('ball') ? `Followed over ${S.dots.length} pictures` : '';
  $('lengthAgain').hidden = !done('length') || name === 'length';
  $('ballAgain').hidden = !done('ball') || name === 'ball';
  lock();
  said('');
  draw();
}
const done = (s) => (s === 'length' ? S.marks.length === 2 : s === 'ball' || s === 'dots' ? S.dots.length > 7 : false);
function lock() {
  over.classList.toggle('aim', mode !== 'none' && !busy);
  $('steps').inert = busy;
  for (const id of ['play', 'back', 'on', 'when']) $(id).disabled = busy;
}
$('lengthAgain').onclick = () => {
  S.dots = [];
  S.answer = null;
  $('result').hidden = $('more').hidden = true;
  step('length');
};
$('ballAgain').onclick = async () => {
  const k = S.dots[0]?.k ?? S.k;
  S.dots = [];
  S.answer = null;
  $('result').hidden = $('more').hidden = true;
  step('ball');
  await show(k);
};
const LENGTHS = { marks: null, post: 2.44, goal: 7.32, spot: 11 };
$('what').onchange = () => {
  const known = LENGTHS[$('what').value];
  $('metersBox').hidden = known !== null;
};
const chosen = () => LENGTHS[$('what').value] ?? Number($('meters').value.replace(',', '.'));
async function placed(x, y) {
  if (mode === 'length') {
    const m = chosen();
    if (!(m > 0.05 && m < 120)) return said('First type how long it is, in meters.');
    S.marks.push([x, y]);
    if (S.marks.length === 1) {
      said('Now press the other end.');
      return draw();
    }
    const [a, b] = S.marks;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 20) {
      S.marks = [];
      said('Those two are almost the same place. Press the two ends.');
      return draw();
    }
    S.length = m;
    said('');
    step('ball');
  } else if (mode === 'ball') await track(x, y);
  else if (mode === 'dot') {
    const i = S.dots.findIndex((d) => d.k >= S.k),
      dot = { k: S.k, t: S.t, x, y };
    if (i < 0) S.dots.push(dot);
    else S.dots.splice(i, S.dots[i].k === S.k ? 1 : 0, dot);
    mode = 'none';
    lock();
    work();
  }
}

/* ---------- Following the ball ---------- */
const sheet = document.createElement('canvas'),
  pad = sheet.getContext('2d', { willReadFrequently: true }),
  tiny = document.createElement('canvas'),
  dab = tiny.getContext('2d', { willReadFrequently: true });
tiny.width = tiny.height = 48;
/** A thumbnail of what is on the sheet, enough to tell how bright it is. */
function glance() {
  dab.drawImage(sheet, 0, 0, 48, 48);
  return dab.getImageData(0, 0, 48, 48).data;
}
function picture() {
  if (sheet.width !== S.W || sheet.height !== S.H) {
    sheet.width = S.W;
    sheet.height = S.H;
  }
  pad.drawImage(film, 0, 0, S.W, S.H);
}
const perMeter = () => Math.hypot(S.marks[1][0] - S.marks[0][0], S.marks[1][1] - S.marks[0][1]) / S.length;
async function track(x, y) {
  busy = true;
  mode = 'none';
  lock();
  const real = S.fps * S.slow,
    from = S.k,
    r = Math.max(2.2, BALL.r * perMeter()),
    last = Math.min(S.n - 1, from + Math.ceil(5 * real)),
    N = 9,
    span = Math.min(last - from, Math.round(1.6 * real)),
    all = [];
  said('Learning what the picture looks like without the ball…');
  for (let i = 0; i < N; i++) {
    await seek(from + Math.round((i / (N - 1)) * span));
    picture();
    all.push(pad.getImageData(0, 0, S.W, S.H).data);
  }
  await sleep(20);
  const scene = middle(all);
  pad.putImageData(new ImageData(scene, S.W, S.H), 0, 0);
  const plain = glance(),
    stir = all
      .map((p) => {
        pad.putImageData(new ImageData(p, S.W, S.H), 0, 0);
        return restless(p, scene, light(glance(), plain));
      })
      .sort((a, b) => a - b)[N >> 1];
  S.moved = stir > 0.12;
  let lit = [1, 1, 1];
  const look = (x, y, w, h) => change(pad.getImageData(x, y, w, h).data, w, h, scene, S.W, x, y, lit);
  all.length = 0;
  // Where exactly the ball is in the picture that was pressed.
  S.t = await seek(from);
  picture();
  lit = light(glance(), plain);
  const R = Math.ceil(3.2 * r),
    x0 = Math.max(0, Math.round(x - R)),
    y0 = Math.max(0, Math.round(y - R)),
    w = Math.min(S.W, x0 + 2 * R) - x0,
    h = Math.min(S.H, y0 + 2 * R) - y0,
    map = look(x0, y0, w, h),
    [best] = rounds(map, w, h, r)
      .filter((c) => Math.hypot(x0 + c[0] - x, y0 + c[1] - y) < 1.6 * r)
      .sort((a, b) => b[2] - a[2]);
  if (best) {
    const [cx, cy] = centre(map, w, h, best[0], best[1], 1.25 * r);
    x = x0 + cx;
    y = y0 + cy;
  }
  const times = new Map([[from, S.t]]),
    ball = follow({
      x,
      y,
      k: from,
      r,
      reach: (42 / real) * perMeter(),
      wait: Math.max(3, Math.round(0.06 * real)),
      still: Math.max(4, Math.round(real / 4)),
      W: S.W,
      H: S.H,
    });
  for (let k = from + 1; k <= last && !ball.over; k++) {
    const t = await seek(k);
    if (t <= times.get(k - 1)) {
      times.set(k, times.get(k - 1));
      continue; // the same picture again: phones do not keep perfect time
    }
    times.set(k, t);
    picture();
    lit = light(glance(), plain);
    ball.step(k, look);
    if (k % 3 === 0) {
      S.dots = ball.points.map(([k, x, y]) => ({ k, t: times.get(k), x, y }));
      S.k = k;
      said(`Following the ball: ${S.dots.length} pictures.`);
      draw();
    }
  }
  S.dots = tidy(flight(ball.points, r), r).map(([k, x, y]) => ({ k, t: times.get(k), x, y }));
  busy = false;
  if (S.dots.length < 8) {
    S.dots = [];
    await show(from);
    step('ball');
    said(
      S.moved
        ? 'The whole picture moves, so the ball cannot be told apart. The phone has to stand still while it films.'
        : 'The ball was lost after a few pictures. Press it where it is clear of the foot, and check that the marked length is right.',
    );
    return;
  }
  // A slow ball is a throw until somebody says otherwise.
  const path = points(),
    [a, b] = [path[0], path[Math.min(path.length - 1, 6)]];
  S.kind = Math.hypot(b[1] - a[1], b[2] - a[2]) / perMeter() / (b[0] - a[0]) < 9.5 ? 'throw' : 'kick';
  await show(S.dots[0].k);
  work();
  $('result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

/* ---------- The answer ---------- */
const points = () => S.dots.map((d) => [d.t / S.slow, d.x, d.y]),
  number = (id) => Number($(id).value.replace(',', '.'));
function work() {
  S.answer = null;
  if (S.dots.length >= 6) {
    const along = number('along'),
      toward = number('toward'),
      told = $('along').value !== '' && $('toward').value !== '' && along > 1,
      far = number('far');
    S.set = {
      a: S.marks[0],
      b: S.marks[1],
      length: S.length,
      upright: Math.abs(S.marks[1][1] - S.marks[0][1]) > Math.abs(S.marks[1][0] - S.marks[0][0]),
      far: far > 0.5 ? far : 12,
      w: S.W,
      h: S.H,
      told,
      turn: told ? (Math.atan2(toward, along) * 180) / Math.PI : 0,
      click: Math.max(1.5, (0.75 * S.W) / Math.max(1, over.clientWidth)),
    };
    try {
      S.answer = measure({ points: points(), set: S.set, kind: S.kind });
      if (!Object.values(S.answer.is).flat().every(Number.isFinite)) S.answer = null;
    } catch {
      S.answer = null;
    }
  }
  step('dots');
  tell();
  $('close').closest('.closeups').hidden = false;
  closeUp(
    $('close'),
    S.dots.find((d) => d.k === S.k),
  );
}
/** Turns a second from the two marked pictures, with how far off it could be, or null. */
function turning() {
  const { a, b } = S.spin,
    n = Number($('turns').value);
  if (!a || !b || a.k === b.k || !(n > 0)) return null;
  const T = Math.abs(b.t - a.t) / S.slow,
    way = $('way').value === 'top' ? -1 : 1;
  return [(way * n) / T, Math.hypot(0.06 / T, (n / T) * (1 / (S.fps * S.slow) / T))]; // the tape is read to about 20 degrees
}
const more = (v, d) => (v < 0.5 * 10 ** -d ? 10 ** -d : v), // never "± 0"
  plus = ([v, e], d = 0, by = 1) => `${near(v * by, d)} ± ${near(more(e * by, d), d)}`;
const TIPS = {
  'Finding the ball': 'A sharper film helps: more light, and the ball larger in the picture.',
  'The length you marked': 'Mark a longer length, and press its ends exactly.',
  'The ball coming toward the camera or going away': 'Type where the ball came down, under “Make it more exact”.',
  'The phone leaning': 'Stand the phone upright, not tilted up or down.',
  'Air drag on a slow ball': 'This is small. A heavier or slower ball would make it smaller still.',
};
async function tell() {
  const A = S.answer,
    kick = S.kind === 'kick',
    turn = turning(),
    data = await pros;
  $('result').hidden = $('more').hidden = !A;
  $('kindKick').checked = kick;
  $('kindThrow').checked = !kick;
  $('dotCount').textContent =
    `${S.dots.length} dots over ${near((S.dots.at(-1).t - S.dots[0].t) / S.slow, 2)}${nb}seconds.`;
  $('spinSays').textContent = turn
    ? `${near(Math.abs(turn[0]), 1)} ± ${near(more(turn[1], 1), 1)} turns a second.`
    : S.spin.a
      ? 'Now step on to where the tape points the same way again, and press “Second”.'
      : '';
  if (!A) return;
  const { is } = A,
    rows = [],
    notes = [];
  if (kick) {
    const lift = is.lift,
      about = spinFor(Math.min(0.345, Math.abs(lift[0]))) / TURN;
    rows.push([
      'Speed',
      `${plus(is.speed, 0, 3.6)}${nb}km/h`,
      data
        ? `At the first dot. Half of the professionals’ long kicks left at ${near(kmh(data.sum.speed[0]))} to ${near(kmh(data.sum.speed[2]))}${nb}km/h.`
        : '',
    ]);
    rows.push(['Angle', `${plus(is.up)}°`, 'Above level, at the first dot.']);
    if (turn) {
      const says = magnus(Math.abs(turn[0]) * TURN) * Math.sign(turn[0]);
      rows.push([
        'Spin, from the tape',
        `${plus([Math.abs(turn[0]), turn[1]], 1)}${nb}turns/s`,
        `By the wind tunnel that gives a lift number of ${near(says, 2)}. This flight needed ${plus(lift, 2)}.`,
      ]);
    } else
      rows.push([
        'Spin',
        Math.abs(lift[0]) < Math.max(0.03, lift[1]) ? 'Close to none' : `About ${near(about)}${nb}turns/s`,
        `${lift[0] < 0 ? 'Topspin' : 'Backspin'}, worked out from how hard the air pushed. Tape on the ball would measure it.`,
      ]);
    rows.push([
      'Drag number',
      plus(is.cd, 2),
      is.cd[1] > 0.07
        ? 'This film leaves it wide open. See what would help, below.'
        : 'How much the air holds the ball back.',
    ]);
    rows.push([
      'Would carry',
      `About ${near(is.far[0])}${nb}m`,
      `An estimate: the same path, followed down to the grass. Between ${near(Math.max(0, is.far[0] - is.far[1]))} and ${near(is.far[0] + is.far[1])}${nb}m.`,
    ]);
  } else {
    const off = Math.abs(is.g[0] - 9.8);
    rows.push([
      'Gravity',
      `${plus(is.g, 2)}${nb}m/s²`,
      off <= is.g[1]
        ? 'The textbook says 9.8, and that is inside your range.'
        : is.speed[0] > 10
          ? 'The textbook says 9.8. This ball is too fast for it: the air pushes it too much. Throw it slowly, in a high arc.'
          : 'The textbook says 9.8. This is further off than it should be, so check the marked length first.',
    ]);
    rows.push(['Speed', `${plus(is.speed, 1, 3.6)}${nb}km/h`, 'At the first dot.']);
    rows.push(['Angle', `${plus(is.up)}°`, 'Above level, at the first dot.']);
    if (turn) rows.push(['Spin, from the tape', `${plus([Math.abs(turn[0]), turn[1]], 1)}${nb}turns/s`, '']);
  }
  rows.push([
    'The line’s miss',
    `${near(A.miss * 100, 1)}${nb}cm`,
    'How far the fitted path usually is from the dots.',
  ]);
  $('facts').innerHTML = rows
    .map(([a, b, c]) => `<div><dt>${a}</dt><dd>${b}</dd><dd class="why">${c}</dd></div>`)
    .join('');
  $('facts').dataset.n = rows.length;
  if (S.slow === 1) {
    const k = slowed(points(), S.set);
    if (k)
      notes.push(
        `This film seems to play ${k} times slower than life: the ball falls far too slowly. <button type="button" class="textlink" data-slow="${k}">Yes, it is slow motion</button>`,
      );
  }
  if (S.moved || A.miss > 0.045)
    notes.push(
      'The dots do not lie on one smooth path. The phone may have moved, or a dot is on the wrong thing: step through the pictures and look.',
    );
  if (A.time < 0.35)
    notes.push('The ball is in the picture for only a short time. Film from farther away to see more of the flight.');
  if (S.example) {
    const [v, truth] = [spot(S.example, S.dots[0].t), S.example.is];
    notes.push(
      `A computer drew this film, so the true answer is known: ${near(kmh(v))}${nb}km/h at the first dot, a lift number of ${truth.lift} and a drag number of ${truth.cd}. The page was given only the two marks and one press on the ball. It found ${near(kmh(is.speed[0]))}${nb}km/h${kick ? `, ${near(is.lift[0], 2)} and ${near(is.cd[0], 2)}` : ''}.`,
    );
  }
  $('notes').innerHTML = notes.map((n) => `<p>${n}</p>`).join('');
  $('notes').hidden = !notes.length;
  // How sure, and why.
  const main = kick ? 'speed' : 'g',
    list = [...A.why[main]].sort((a, b) => b[1] - a[1]),
    most = list[0][1] || 1,
    show = (v) => (kick ? `${near(kmh(v), 1)}${nb}km/h` : `${near(v, 2)}${nb}m/s²`);
  $('sureOf').textContent = kick
    ? 'What could move the speed, and by how much.'
    : 'What could move your number for gravity, and by how much.';
  $('sure').innerHTML = list
    .map(
      ([name, v]) =>
        `<li><span>${name}</span><i><b style="width:${Math.max(1, (v / most) * 100).toFixed(1)}%"></b></i><em>${show(v)}</em></li>`,
    )
    .join('');
  const worst = kick ? [...A.why.cd].sort((a, b) => b[1] - a[1])[0][0] : list[0][0];
  $('tip').textContent = kick
    ? `For the drag number, the largest doubt is “${worst.toLowerCase()}”. ${TIPS[worst]}`
    : TIPS[worst];
  $('beside').hidden = !kick || !data;
  if (kick && data) {
    cloudView ??= dragCloud('besideDots', 'besideTip', data, () =>
      S?.answer && S.kind === 'kick' ? [S.answer.is.lift[0], S.answer.is.cd[0], S.answer.is.cd[1]] : null,
    );
    cloudView.draw();
  }
  draw();
}
let cloudView = null;
/** How fast the ball of the example really goes at a moment of its film. */
function spot({ q, kick }, t) {
  const d = 0.002,
    [, y, z, , y2, z2] = model(q, [Math.max(0, t - kick - d), t - kick + d]);
  return Math.hypot(y2 - y, z2 - z) / (2 * d);
}
$('notes').onclick = (e) => {
  const k = e.target.dataset.slow;
  if (!k) return;
  $('slow').value = k;
  $('slow').onchange();
};
$('slow').onchange = () => {
  S.slow = Number($('slow').value);
  if (S.dots.length) work();
};
$('fps').onchange = async () => {
  const f = number('fps');
  if (!(f >= 5 && f <= 1000)) return;
  const t = S.t;
  S.fps = f;
  S.n = Math.max(1, Math.floor(film.duration * f + 0.01));
  $('when').max = S.n - 1;
  for (const d of S.dots) d.k = Math.round(d.t * f);
  await show(Math.floor(t * f));
  if (S.dots.length) work();
};
for (const id of ['far', 'along', 'toward']) $(id).oninput = () => S.dots.length && work();
for (const id of ['kindKick', 'kindThrow'])
  $(id).onchange = () => {
    S.kind = $('kindKick').checked ? 'kick' : 'throw';
    work();
  };

/* ---------- Putting dots right, and the spin ---------- */
$('moveDot').onclick = () => {
  mode = 'dot';
  lock();
  said('Press the middle of the ball in this picture.');
};
$('dropDot').onclick = () => {
  const n = S.dots.length;
  S.dots = S.dots.filter((d) => d.k !== S.k);
  if (S.dots.length === n) return said('There is no dot in this picture.');
  work();
  said('Taken out.');
};
$('endHere').onclick = () => {
  const left = S.dots.filter((d) => d.k <= S.k);
  if (left.length < 8) return said('That would leave too few dots. Move to a later picture first.');
  S.dots = left;
  work();
  said('The flight now ends at this picture.');
};
/** The ball in one picture, large, so the tape can be seen. */
function closeUp(canvas, dot) {
  const c = canvas.getContext('2d'),
    m = canvas.width;
  c.fillStyle = '#0a1018';
  c.fillRect(0, 0, m, m);
  if (!dot || busy) return;
  const R = Math.max(5, BALL.r * perMeter() * 1.5),
    s = film.videoWidth / S.W;
  c.imageSmoothingQuality = 'high';
  c.drawImage(film, (dot.x - R) * s, (dot.y - R) * s, 2 * R * s, 2 * R * s, 0, 0, m, m);
}
for (const [id, key] of [
  ['first', 'a'],
  ['second', 'b'],
])
  $(id).onclick = () => {
    const d = S.dots.find((d) => d.k === S.k);
    if (!d) return said('Move to a picture with a dot on the ball.');
    said('');
    S.spin[key] = { k: d.k, t: d.t };
    closeUp($(`${id}Pic`), d);
    tell();
  };
$('turns').oninput = $('way').onchange = () => tell();

/* ---------- The picture ---------- */
let box = [1, 1, 1];
function draw() {
  const r = Math.min(2, devicePixelRatio || 1),
    w = over.clientWidth,
    h = over.clientHeight;
  if (!w || !S) return;
  if (over.width !== Math.round(w * r) || over.height !== Math.round(h * r)) {
    over.width = Math.round(w * r);
    over.height = Math.round(h * r);
  }
  ctx.setTransform(r, 0, 0, r, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const s = w / S.W;
  box = [w, h, s];
  ctx.lineCap = ctx.lineJoin = 'round';
  const stroke = (color, wide, path) => {
      ctx.beginPath();
      path();
      ctx.strokeStyle = '#0a1018b0';
      ctx.lineWidth = wide + 2;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.stroke();
    },
    plusAt = ([x, y], n = 7) => {
      ctx.moveTo(x * s - n, y * s);
      ctx.lineTo(x * s + n, y * s);
      ctx.moveTo(x * s, y * s - n);
      ctx.lineTo(x * s, y * s + n);
    };
  if (S.marks.length) {
    stroke('#ffffff', 1.5, () => {
      for (const m of S.marks) plusAt(m);
      if (S.marks[1]) {
        ctx.moveTo(S.marks[0][0] * s, S.marks[0][1] * s);
        ctx.lineTo(S.marks[1][0] * s, S.marks[1][1] * s);
      }
    });
    if (S.marks[1]) {
      const x = ((S.marks[0][0] + S.marks[1][0]) / 2) * s,
        y = ((S.marks[0][1] + S.marks[1][1]) / 2) * s;
      ctx.font = '600 13px Archivo, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0a1018c0';
      const words = `${near(S.length, S.length % 1 ? 2 : 0)} m`;
      ctx.strokeText(words, x, y + 20);
      ctx.fillStyle = '#fff';
      ctx.fillText(words, x, y + 20);
    }
  }
  if (S.answer)
    stroke('#4fd39a', 2, () => {
      S.answer.drawn.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
    });
  // Dots that would touch are left out of the drawing, or they hide the line.
  ctx.fillStyle = '#fff';
  let last = null;
  for (const d of S.dots) {
    if (last && Math.hypot(d.x - last.x, d.y - last.y) * s < 7) continue;
    last = d;
    ctx.beginPath();
    ctx.arc(d.x * s, d.y * s, 1.7, 0, 7);
    ctx.fill();
  }
  const now = S.dots.find((d) => d.k === S.k);
  if (now)
    stroke('#ffd83d', 1.5, () => ctx.arc(now.x * s, now.y * s, Math.max(6, BALL.r * perMeter() * s * 1.35), 0, 7));
  if (cross && mode !== 'none' && !busy) {
    stroke('#ffffff', 1, () => plusAt(cross, 9));
    // A magnifying glass beside the pointer, because a finger hides what it presses.
    const R = Math.min(62, w * 0.17),
      zoom = 4,
      [x, y] = [cross[0] * s, cross[1] * s],
      cx = Math.max(R + 4, Math.min(w - R - 4, x + (x > w / 2 ? -1 : 1) * (R + 26))),
      cy = Math.max(R + 4, Math.min(h - R - 4, y - R - 18)),
      part = R / zoom / s,
      f = film.videoWidth / S.W;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, 7);
    ctx.fillStyle = '#0a1018';
    ctx.fill();
    ctx.clip();
    ctx.drawImage(
      film,
      (cross[0] - part) * f,
      (cross[1] - part) * f,
      2 * part * f,
      2 * part * f,
      cx - R,
      cy - R,
      2 * R,
      2 * R,
    );
    ctx.restore();
    stroke('#ffffff', 1, () => {
      ctx.moveTo(cx - 8, cy);
      ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8);
      ctx.lineTo(cx, cy + 8);
      ctx.moveTo(cx + R, cy);
      ctx.arc(cx, cy, R, 0, 7);
    });
  }
  $('when').value = S.k;
  $('whenText').textContent = `${near(S.t / S.slow, 3)} s`;
  if (S.dots.length && !playing && !busy) closeUp($('close'), now);
}
new ResizeObserver(() => draw()).observe(over);
const spotOf = (e) => {
  const b = over.getBoundingClientRect();
  return [((e.clientX - b.left) / b.width) * S.W, ((e.clientY - b.top) / b.height) * S.H];
};
over.onpointermove = (e) => {
  if (!S || mode === 'none' || busy) return;
  cross = spotOf(e);
  draw();
};
over.onpointerdown = (e) => {
  if (!S || mode === 'none' || busy) return;
  over.setPointerCapture(e.pointerId);
  cross = spotOf(e);
  draw();
};
over.onpointerup = (e) => {
  if (!S || mode === 'none' || busy || !cross) return;
  const [x, y] = spotOf(e);
  if (e.pointerType !== 'mouse') cross = null;
  if (x >= 0 && y >= 0 && x <= S.W && y <= S.H) placed(x, y);
};
over.onpointerleave = (e) => {
  if (e.pointerType === 'mouse' && cross) {
    cross = null;
    if (S) draw();
  }
};
over.onkeydown = (e) => {
  if (!S || busy) return;
  const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (mode === 'none') return;
  if (go) {
    e.preventDefault();
    const n = e.shiftKey ? 20 : 2;
    cross ??= [S.W / 2, S.H / 2];
    cross = [Math.max(0, Math.min(S.W, cross[0] + go[0] * n)), Math.max(0, Math.min(S.H, cross[1] + go[1] * n))];
    draw();
  } else if (e.key === 'Enter' && cross) {
    e.preventDefault();
    placed(...cross);
  }
};

/* ---------- Playing ---------- */
function pause() {
  playing = false;
  film.pause();
  $('play').textContent = 'Play';
}
function tick() {
  if (!playing) return;
  S.t = film.currentTime;
  S.k = Math.min(S.n - 1, Math.floor(S.t * S.fps));
  if (film.ended) {
    pause();
    draw();
    return;
  }
  draw();
  requestAnimationFrame(tick);
}
$('play').onclick = async () => {
  if (playing) {
    pause();
    return show(S.k);
  }
  if (S.k >= S.n - 2) await show(0);
  // A film that is not slow yet is shown slowly, or a kick is over before it can be seen.
  film.playbackRate = S.slow > 1 ? 1 : 0.25;
  playing = true;
  $('play').textContent = 'Pause';
  await film.play().catch(pause);
  tick();
};
const go = (d) => {
  if (playing) pause();
  return show(S.k + d);
};
$('back').onclick = () => go(-1);
$('on').onclick = () => go(1);
let want = null;
$('when').oninput = async () => {
  if (!S) return;
  if (playing) pause();
  const first = want === null;
  want = Number($('when').value);
  if (!first) return;
  while (want !== null) {
    const k = want;
    await show(k);
    if (want === k) want = null;
  }
};

/* ---------- The example ---------- */
$('tryIt').onclick = async () => {
  const about = await getJSON('data/physics/example-kick.json').catch(() => null),
    src = new URL('data/physics/example-kick.mp4', import.meta.url).href;
  if (!about || !(await open(src, 'The example', about))) return;
  S.marks = about.marks;
  S.length = about.length;
  $('what').value = 'marks';
  $('meters').value = about.length;
  $('what').onchange();
  step('ball');
  await show(Math.round((about.kick + 0.05) * about.hz));
  await sleep(500);
  if (S?.example === about) await track(...about.ball);
};

/* ---------- The kicks that were kept ---------- */
const clean = (l) =>
  Array.isArray(l)
    ? l.filter((k) => k && typeof k.name === 'string' && k.is && KINDS[k.kind] && Array.isArray(k.dots)).slice(0, 60)
    : [];
let kept = [];
try {
  kept = clean(JSON.parse(localStorage.getItem(KEEP) ?? '[]'));
} catch {
  /* nothing kept yet */
}
function store() {
  try {
    localStorage.setItem(KEEP, JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}
const pair = (k, key) => (Array.isArray(k.is[key]) && k.is[key].every(Number.isFinite) ? k.is[key] : null);
function list() {
  $('kept').hidden = !kept.length;
  const cell = (p, d, by = 1) => (p ? plus(p, d, by) : '–');
  $('keptRows').innerHTML = kept
    .map(
      (k, i) =>
        `<tr><th scope="row">${esc(k.name)}</th><td>${KINDS[k.kind].name}</td><td>${cell(pair(k, 'speed'), 1, 3.6)}</td><td>${cell(pair(k, 'up'), 0)}</td><td>${cell(pair(k, 'spin'), 1)}</td><td>${cell(pair(k, 'lift'), 2)}</td><td>${cell(pair(k, 'cd'), 2)}</td><td>${cell(pair(k, 'g'), 2)}</td><td><button type="button" class="textlink" data-drop="${i}" aria-label="Delete ${esc(k.name)}">Delete</button></td></tr>`,
    )
    .join('');
  const g = kept
    .map((k) => pair(k, 'g')?.[0])
    .filter(Boolean)
    .sort((a, b) => a - b);
  $('together').textContent =
    g.length > 2
      ? `Your ${g.length} throws together put gravity at ${near(g.length % 2 ? g[g.length >> 1] : (g[g.length / 2 - 1] + g[g.length / 2]) / 2, 2)}${nb}m/s², from ${near(g[0], 2)} to ${near(g.at(-1), 2)}.`
      : 'Kept in this browser only.';
}
$('keep').onclick = () => {
  const { is, miss, n, time } = S.answer,
    turn = turning(),
    round = (p) => p.map((v) => Number(v.toFixed(4)));
  kept.push({
    name: $('kickName').value.trim().slice(0, 60) || `${KINDS[S.kind].name} ${kept.length + 1}`,
    kind: S.kind,
    when: new Date().toISOString().slice(0, 10),
    is: Object.fromEntries([...Object.entries(is), ...(turn ? [['spin', turn]] : [])].map(([k, v]) => [k, round(v)])),
    miss: Number(miss.toFixed(4)),
    n,
    time: Number(time.toFixed(3)),
    dots: S.answer.path.map((p) => p.map((v) => Number(v.toFixed(4)))),
  });
  $('kickName').value = '';
  $('keepSays').textContent = store()
    ? 'Kept.'
    : 'This browser does not let the page keep anything, so save the table before you leave.';
  list();
};
$('keptRows').onclick = (e) => {
  const i = e.target.dataset.drop;
  if (i === undefined) return;
  kept.splice(Number(i), 1);
  store();
  list();
};
$('table').onclick = () => {
  const cols = [
    ['speed', 'Speed (m/s)'],
    ['up', 'Angle (degrees)'],
    ['spin', 'Spin (turns/s)'],
    ['lift', 'Lift number'],
    ['cd', 'Drag number'],
    ['g', 'Gravity (m/s2)'],
    ['far', 'Carry, estimated (m)'],
  ];
  download(
    'my kicks.csv',
    toCSV([
      ['Name', 'What', 'Date', ...cols.flatMap(([, c]) => [c, 'plus or minus']), 'Usual miss (m)', 'Dots', 'Seconds'],
      ...kept.map((k) => [
        k.name,
        KINDS[k.kind].name,
        k.when,
        ...cols.flatMap(([c]) => pair(k, c) ?? [null, null]),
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
    toCSV([['Name', 'Seconds', 'Along (m)', 'Height (m)'], ...kept.flatMap((k) => k.dots.map((d) => [k.name, ...d]))]),
  );
list();
