// A game of the maker's own team, with the map that follows it: every player in the picture, twice a second.
// On this computer the film plays beside the map. The public page has no film, so the map runs on a clock of its own.
import { $, param, setParams } from './site.js';
import { createPitch, el } from './pitch.js';
import { esc } from './views.js';
import { minuteAt, onPitch, openGame } from './teamplay.js';

const season = await (await fetch('/my-team/data/season.json')).json(),
  open = !season.film, // the public page
  withFilm = season.games.filter((g) => (open ? g.followed : g.film)),
  film = open ? clock() : $('film'),
  asked = param('g'),
  game = withFilm.find((g) => g.key === asked) ?? withFilm.findLast((g) => g.followed) ?? withFilm.at(-1);
$('which').value = game.key;
$('which').onchange = () => location.assign(`/my-team/game/?g=${encodeURIComponent($('which').value)}`);
$('name').textContent = `${game.home ? `${season.team} – ${game.against}` : `${game.against} – ${season.team}`}`;
$('about').textContent =
  `${new Date(`${game.date}T12:00`).toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long' })}, ${(game.home ? game.goals : [...game.goals].reverse()).join('–')}`;
document.title = `${game.against}, ${open ? 'the map' : 'film and map'}: Every Touch`;
const from = Number(param('t'));
if (!open) {
  film.src = `${season.film}games/${encodeURIComponent(game.key)}_full.mp4`;
  film.addEventListener('loadedmetadata', () => {
    if (from > 0) film.currentTime = from;
  });
}
const clips = season.clips.filter((c) => c.game === game.key && c.at !== null).sort((a, b) => a.at - b.at);

if (game.followed) {
  const g = openGame(await (await fetch(`/my-team/data/${encodeURIComponent(game.key)}.json`)).json());
  if (open) film.fit(g, from);
  else if (!(from > 0))
    film.addEventListener('loadedmetadata', () => (film.currentTime = g.halves[0].start), { once: true });
  follow(g);
} else {
  for (const id of ['mapBox', 'stripBox', 'after', 'more']) $(id).hidden = true;
  document.querySelector('.room2').classList.add('alone');
  document.querySelector('.explain').hidden = true;
}

/** Stands in for the film on the public page: it can do the few things the map needs from one. */
function clock() {
  let halves = [],
    at = 0,
    last = null;
  const run = $('run'),
    when = $('when'),
    lengths = () => halves.map((h) => h.end - h.start),
    show = () => {
      const h = Math.max(
          0,
          halves.findIndex((x) => at <= x.end),
        ),
        into = at - halves[h].start;
      when.value = Math.round((h ? lengths()[0] : 0) + into);
      $('minute').textContent = `${minuteAt(halves, at)}'`;
      when.setAttribute('aria-valuetext', `Minute ${minuteAt(halves, at)}`);
    },
    me = {
      get paused() {
        return last === null;
      },
      get currentTime() {
        return at;
      },
      set currentTime(t) {
        at = Math.min(halves.at(-1).end, Math.max(halves[0].start, t));
        if (halves[1] && at > halves[0].end && at < halves[1].start) at = halves[1].start;
        show();
      },
      play() {
        if (at >= halves.at(-1).end) me.currentTime = halves[0].start;
        last = performance.now();
        run.textContent = 'Pause';
      },
      pause() {
        last = null;
        run.textContent = 'Play';
      },
      /** Called with every picture. Half-time is skipped. */
      tick() {
        if (last === null) return;
        const now = performance.now();
        // A page that was out of sight does not leap ahead.
        me.currentTime = at + (Math.min(250, now - last) / 1000) * Number($('rate').value);
        last = now;
        if (at >= halves.at(-1).end) me.pause();
      },
      fit(g, t) {
        halves = g.halves;
        when.max = Math.round(lengths().reduce((a, b) => a + b, 0));
        me.currentTime = t > 0 ? t : g.seenFrom(halves[0].start);
        run.disabled = when.disabled = false;
      },
      scrollIntoView: (how) => $('mapBox').scrollIntoView(how),
    };
  run.onclick = () => (me.paused ? me.play() : me.pause());
  when.oninput = () => {
    const [first] = lengths(),
      s = Number(when.value);
    me.currentTime = s <= first ? halves[0].start + s : halves[1].start + s - first;
  };
  return me;
}

function follow(g) {
  let cursor = null,
    place = () => null;
  // ---------- The map ----------
  const pitch = createPitch($('map'), 'Where the players in the picture are'),
    shade = el('path', { class: 'unseen', 'fill-rule': 'evenodd' }, pitch.svg),
    people = el('g', { class: 'people' }, pitch.svg),
    [cx, cy] = onPitch(g, ...g.camera),
    dots = new Map(),
    NAMES = { us: 'us', them: 'them', keeper: 'our goalkeeper', theirKeeper: 'their goalkeeper', ref: 'referee' };
  el(
    'path',
    { d: `M${cx - 1.6} ${cy + 2.4}L${cx} ${cy - 0.2}L${cx + 1.6} ${cy + 2.4}z`, class: 'cameraspot' },
    pitch.svg,
  );
  // Each half can have its own shirts: the goalkeeper may change, or change shirts.
  let keyed = null;
  const shirts = (h) => g.halves[Math.max(h, 0)].colors ?? g.colors;
  function key(h) {
    const colors = shirts(h);
    if (keyed === colors) return;
    keyed = colors;
    $('key').innerHTML = `${['us', 'keeper', 'them', 'theirKeeper', 'ref']
      .filter((k) => colors[k])
      .map((k) => `<span><i style="background:${esc(colors[k])}"></i>${NAMES[k]}</span>`)
      .join('')}<span class="toward" id="way"></span>`;
  }
  function draw(t) {
    const h = g.half(t);
    key(h);
    const q = g.index(t),
      v = g.view[Math.round(q)],
      now = g.at(q),
      here = new Set();
    for (const p of now) {
      here.add(p.i);
      let c = dots.get(p.i);
      if (!c) {
        c = el('circle', { r: p.k === 'ref' ? 1.2 : 1.9, fill: shirts(h)[p.k], class: p.k }, people);
        dots.set(p.i, c);
      }
      const [x, y] = onPitch(g, p.x, p.y);
      c.setAttribute('cx', x.toFixed(2));
      c.setAttribute('cy', y.toFixed(2));
    }
    for (const [i, c] of dots)
      if (!here.has(i)) {
        c.remove();
        dots.delete(i);
      }
    // Everything the camera does not see is darker.
    let hole = '';
    if (v) {
      const edge = (a) => {
        const r = (a / 10) * (Math.PI / 180);
        return onPitch(g, g.camera[0] + 200 * Math.sin(r), g.camera[1] + 200 * Math.cos(r));
      };
      hole = `M${cx} ${cy}L${edge(v[0]).map((n) => n.toFixed(1))}L${edge(v[1]).map((n) => n.toFixed(1))}z`;
    }
    shade.setAttribute('d', `M0 0H120V80H0z${hole}`);
    $('way').textContent =
      h < 0 ? '' : !v ? 'No map for this moment' : g.way(h) > 0 ? 'We attack to the right' : 'We attack to the left';
    if (cursor) {
      const x = place(t);
      cursor.setAttribute('visibility', x === null ? 'hidden' : 'visible');
      if (x !== null) cursor.setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
    }
  }

  // ---------- Where the play was ----------
  const play = g.play(2);
  let drawnFor = 0;
  // Drawn at the width it is shown at, and again when that changes, so the words on it keep their size.
  function strip() {
    const W = Math.max(320, $('playStrip').clientWidth - 28);
    if (W === drawnFor) return;
    drawnFor = W;
    $('playStrip').querySelector('svg.playline')?.remove();
    const H = 150,
      A = 22,
      B = 112,
      GAP = 26,
      all = g.halves.reduce((t, h) => t + h.end - h.start, 0),
      LEFT = 62,
      k = (W - LEFT - GAP - 8) / all,
      begin = [LEFT, LEFT + (g.halves[0].end - g.halves[0].start) * k + GAP],
      y = (x) => (A + B) / 2 - (x * (B - A)) / 2,
      svg = el('svg', {
        viewBox: `0 0 ${W} ${H}`,
        class: 'playline',
        role: 'img',
        'aria-label': 'Where the play was, minute by minute',
      });
    place = (t) => {
      const h = g.half(t);
      return h < 0 ? null : begin[h] + (t - g.halves[h].start) * k;
    };
    $('playStrip').append(svg);
    g.halves.forEach((half, h) => {
      const x0 = begin[h],
        x1 = x0 + (half.end - half.start) * k,
        list = play.filter((p) => p.h === h),
        // Evened out over about 20 seconds, so that one long ball does not make a spike.
        even = list.map((p, i) => {
          const near = list.slice(Math.max(0, i - 5), i + 6);
          return [place(p.t), y(near.reduce((t, q) => t + q.x, 0) / near.length)];
        }),
        line = even.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L'),
        mid = y(0);
      el('rect', { x: x0, y: A, width: x1 - x0, height: B - A, class: 'field' }, svg);
      for (const [name, top, height] of [
        ['theirs', A, mid - A],
        ['ours', mid, B - mid],
      ]) {
        const id = `${name}${h}`,
          clip = el('clipPath', { id }, svg);
        el('rect', { x: x0, y: top, width: x1 - x0, height }, clip);
        if (even.length)
          el(
            'path',
            {
              d: `M${even[0][0].toFixed(1)} ${mid}L${line}L${even.at(-1)[0].toFixed(1)} ${mid}z`,
              class: name,
              'clip-path': `url(#${id})`,
            },
            svg,
          );
      }
      el('line', { x1: x0, x2: x1, y1: mid, y2: mid, class: 'mid' }, svg);
      for (let m = 0; m * 60 <= half.end - half.start; m += 15) {
        const text = el('text', { x: x0 + m * 60 * k, y: H - 20, 'text-anchor': m ? 'middle' : 'start' }, svg);
        text.textContent = `${45 * h + m}'`;
      }
    });
    for (const [text, at] of [
      ['their goal', A + 9],
      ['halfway', y(0) + 4],
      ['our goal', B - 1],
    ]) {
      const n = el('text', { x: LEFT - 8, y: at, 'text-anchor': 'end' }, svg);
      n.textContent = text;
    }
    for (const c of clips) {
      const x = place(c.at + 8);
      if (x === null) continue;
      const m = el(
        'rect',
        { x: x - 1.5, y: 6, width: 3, height: 11, rx: 1, class: `clipmark${c.good ? '' : ' bad'}` },
        svg,
      );
      el('title', {}, m).textContent = `${minuteAt(g.halves, c.at + 8)}' ${c.what.join(', ')}`;
    }
    for (const s of g.goals) {
      const x = place(s.t);
      if (x === null) continue;
      const m = el(
        'circle',
        { cx: x, cy: s.by === 'us' ? A + 6 : B - 6, r: 4.5, class: `goalmark${s.by === 'us' ? '' : ' against'}` },
        svg,
      );
      el('title', {}, m).textContent = `${minuteAt(g.halves, s.t)}' goal for ${s.by === 'us' ? 'us' : 'them'}`;
    }
    cursor = el('line', { x1: 0, x2: 0, y1: 2, y2: B + 6, class: 'cursor', visibility: 'hidden' }, svg);
    svg.addEventListener('click', (e) => {
      const x = ((e.clientX - svg.getBoundingClientRect().left) * W) / svg.getBoundingClientRect().width,
        h = x >= begin[1] - GAP / 2 ? 1 : 0;
      film.currentTime = Math.max(g.halves[h].start, Math.min(g.halves[h].end, g.halves[h].start + (x - begin[h]) / k));
      film.play();
    });
  }
  strip();
  new ResizeObserver(strip).observe($('playStrip'));

  // ---------- Where they stood ----------
  const heat = createPitch($('heat'), 'Where they stood');
  function stood(who) {
    const points = [];
    g.halves.forEach((h, n) => {
      for (let t = h.start; t < h.end; t += 3)
        for (const p of g.at(Math.round(g.index(t)))) {
          if (p.k !== who || (who === 'keeper' && p.x * g.way(n) > 0)) continue;
          const [x, yy] = onPitch(g, p.x, p.y, g.way(n));
          points.push({ x, y: yy });
        }
    });
    // Enough places for a fair picture, few enough to draw at once.
    const step = Math.max(1, Math.floor(points.length / 2500));
    heat.heat(points.filter((_, i) => i % step === 0));
    $('heatNote').textContent = 'While in the picture. Both halves are turned so that we attack to the right.';
  }
  $('who').onchange = (e) => stood(e.target.value);
  stood('us');

  if (g.goals.length)
    $('stripNote').textContent =
      `Press anywhere to go there. Dots are goals. The marks on top are ${open ? `moments of number ${season.me.number} that Taka marked` : 'your clips'}.`;

  // ---------- Long spells ----------
  const spells = g.spells(),
    go = (t) => {
      film.currentTime = t;
      film.play();
      film.scrollIntoView({ block: 'center', behavior: 'smooth' });
    },
    long = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`);
  $('goalPick').hidden = !g.goals.length;
  function showSpells(end) {
    $('spellNote').textContent = end
      ? 'The longest spells with the play at one end. Press one to watch it.'
      : 'About when each goal was scored. Press one to watch from 20 seconds before.';
    if (!end) {
      const score = [0, 0];
      $('spells').innerHTML = g.goals
        .map((s) => {
          score[s.by === 'us' ? 0 : 1]++;
          return `<li><button type="button" data-t="${s.t - 20}"><span>Minute ${minuteAt(g.halves, s.t)}, goal for ${s.by === 'us' ? 'us' : esc(game.against)}</span><span>${(game.home ? score : score.toReversed()).join('–')}</span></button></li>`;
        })
        .join('');
      return;
    }
    const list = spells.filter((s) => s.end === end).slice(0, 6);
    $('spells').innerHTML = list.length
      ? list
          .map(
            (s) =>
              `<li><button type="button" data-t="${s.from - 3}"><span>From minute ${minuteAt(g.halves, s.from)}</span><span>${long(Math.round(s.to - s.from))}</span></button></li>`,
          )
          .join('')
      : '<li><button type="button" disabled>None longer than 20 seconds</button></li>';
  }
  $('end').onchange = (e) => showSpells(Number(e.target.value));
  $('spells').onclick = (e) => {
    const b = e.target.closest('button[data-t]');
    if (b) go(Number(b.dataset.t));
  };
  if (g.goals.length) document.querySelector('#end input[value="0"]').checked = true;
  showSpells(g.goals.length ? 0 : -1);

  // ---------- How we stood ----------
  const shape = g.shape(),
    seen = shape.filter((p) => p.seconds >= 60),
    m = (v) => (v === null ? '–' : `${Math.round(v)}\u00a0m`);
  $('shapeNote').textContent =
    'The usual distance, from moments with at least eight of our ten in the picture, by where the play was.';
  $('shape').innerHTML =
    `<thead><tr><th scope="col"></th>${seen.map((p) => `<th scope="col" class="n">${esc(p.part[0].toUpperCase() + p.part.slice(1))}</th>`).join('')}</tr></thead><tbody>${[
      ['Our goal line to our last defender', 'line'],
      ['Goalkeeper to last defender', 'gap'],
      ['Last defender to furthest player', 'long'],
      ['Side to side', 'wide'],
    ]
      .map(
        ([name, k]) =>
          `<tr><th scope="row">${name}</th>${seen.map((p) => `<td class="n">${m(p[k])}</td>`).join('')}</tr>`,
      )
      .join('')}</tbody>`;

  // ---------- In words ----------
  const share = (l, a, b) => Math.round((l.filter((p) => p.x >= a && p.x < b).length / l.length) * 100),
    thirds = (l) => [share(l, -1.01, -1 / 3), share(l, -1 / 3, 1 / 3), share(l, 1 / 3, 1.01)],
    [ours, middle, theirs] = thirds(play),
    halves = [0, 1].map((h) => thirds(play.filter((p) => p.h === h))),
    kept = g.keeper(),
    [low, mid2, high] = kept.parts,
    said = [`The play was in our third ${ours}% of the time, in the middle ${middle}%, and in theirs ${theirs}%.`];
  if (Math.abs(halves[0][0] - halves[1][0]) >= 6)
    said.push(
      `We were ${halves[1][0] > halves[0][0] ? 'pushed back more' : 'under less pressure'} after half-time: in our third ${halves[0][0]}% of the first half and ${halves[1][0]}% of the second.`,
    );
  if (low.seconds >= 60)
    said.push(
      `Our goalkeeper stood ${low.off.toFixed(0)} m off the line while the play was in our third${mid2.seconds >= 60 ? ` and ${mid2.off.toFixed(0)} m while it was in the middle` : ''}${high.seconds >= 60 ? `, ${high.off.toFixed(0)} m when we attacked` : ''}.`,
    );
  if (clips.length)
    said.push(
      `Taka marked ${clips.length} ${open ? `moments of number ${season.me.number}` : 'clips of yours'} in this game. They are the marks above the chart.`,
    );
  const map = Math.round(g.covered() * 100);
  said.push(
    map > 99
      ? 'The map covers this game from start to end, apart from a few seconds.'
      : `The map covers ${map}% of this game. The rest of the film could not be matched to the pitch lines.`,
  );
  $('says').innerHTML = said.map((s) => `<li>${esc(s)}</li>`).join('');

  const tick = () => {
    film.tick?.();
    draw(film.currentTime);
    requestAnimationFrame(tick);
  };
  tick();
}
setParams({ g: game.key });
