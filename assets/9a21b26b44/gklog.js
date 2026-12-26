// Logging a goalkeeper's game: what happened, where from, where to, how it ended. Kept in this browser after every moment.
// A film from the visitor's own computer can play beside it. It is opened in place and never uploaded.
import { $, param } from './site.js';
import { esc } from './views.js';
import { get, isMine, put } from './locker.js';
import { BAR, LENGTH, POST, WHAT, WIDTH, readGame, readMoment, saved } from './goalkeeper.js';
import { PLACE, SPOT, goalSheet, halfSheet, kickSheet } from './goaldraw.js';

const kept = isMine(param('game')) ? await get('goalkeeper', param('game')).catch(() => null) : null;
if (kept) begin(readGame(kept.game));
else $('none').hidden = false;

function begin(game) {
  $('desk').hidden = false;
  $('name').textContent = `Log the game against ${game.against}`;
  document.title = `Against ${game.against}, goalkeeper log: Every Touch`;
  $('against').textContent = `Against ${game.against}`;
  $('toReport').href = `/analysis/goalkeeper/report/?game=${game.id}`;
  const film = $('film'),
    said = (t) => {
      $('said').textContent = t;
    },
    fresh = (what) => ({ what, how: WHAT[what].hows[0]?.[0], end: null });
  let now = fresh('shot'),
    editing = null, // the moment being changed
    typed = false; // a minute the visitor typed is not overwritten by the film

  // ---------- The form ----------
  const buttons = (id, list, on, key) => {
    $(id).hidden = !list.length;
    $(id).innerHTML = list
      .map(([k, label]) => `<button type="button" data-${key}="${k}" aria-pressed="${k === on}">${label}</button>`)
      .join('');
  };
  /** Which pictures this moment needs, and what each asks. */
  const needs = () => {
    if (now.what === 'shot') return { from: now.how === 'penalty' ? null : 'Where was it hit from?', goal: true };
    if (now.what === 'kick')
      return {
        from:
          now.how === 'goalkick' || now.x === undefined || now.x2 !== undefined
            ? now.how === 'goalkick'
              ? 'Where did it come down?'
              : 'Where from? Then where did it come down?'
            : 'Now press where it came down.',
      };
    return { from: 'Where was the ball? You can leave this out.' };
  };
  const missing = () => {
    if (now.what === 'shot' && now.how !== 'penalty' && now.x === undefined) return 'Press where the shot came from.';
    if (now.what === 'shot' && now.gx === undefined) return 'Press where in the goal it went.';
    if (now.what === 'kick' && now.x2 === undefined) return 'Press on the pitch.';
    return now.end ? '' : 'Choose how it ended.';
  };
  const hand = { from: null, goal: null }; // where the arrow keys are
  function picture(id, kind, svg) {
    const had = document.activeElement?.closest(`#${id}`);
    $(id).innerHTML = svg;
    const s = $(id).firstChild;
    s.setAttribute('tabindex', '0');
    s.dataset.kind = kind;
    if (hand[id]) {
      const [x, y] = hand[id],
        c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      for (const [k, v] of Object.entries({ cx: x, cy: y, r: kind === 'goal' ? 0.18 : 1.3, class: 'hand' }))
        c.setAttribute(k, v);
      s.append(c);
    }
    if (had) s.focus({ preventScroll: true });
  }
  function draw() {
    const kind = WHAT[now.what],
      ask = needs(),
      placed = now.x !== undefined ? [{ ...now, end: now.end ?? 'held' }] : [];
    buttons(
      'whats',
      Object.entries(WHAT).map(([k, w]) => [k, w.label]),
      now.what,
      'what',
    );
    buttons('hows', kind.hows, now.how, 'how');
    buttons('ends', kind.ends, now.end, 'end');
    $('fromBox').hidden = !ask.from;
    $('fromSays').textContent = ask.from ?? '';
    $('goalBox').hidden = !ask.goal;
    if (now.what === 'kick') {
      const from = now.how === 'goalkick' ? { x: 5.5, y: 0 } : now.x === undefined ? null : now;
      picture(
        'from',
        'pitch',
        kickSheet(from ? [{ ...from, x2: now.x2 ?? from.x, y2: now.y2 ?? from.y, end: now.end ?? 'found' }] : [], {
          label: 'The pitch, the goalkeeper’s goal on the left. Press where the ball came down.',
        }),
      );
    } else picture('from', 'half', halfSheet(placed, { label: 'The half in front of the goal. Press a place.' }));
    if (ask.goal)
      picture(
        'goal',
        'goal',
        goalSheet(now.gx === undefined ? [] : [{ ...now, end: now.end ?? 'held' }], {
          label: 'The goal, seen from the pitch. Press where the ball went.',
          thirds: true,
        }),
      );
    $('save').disabled = Boolean(missing());
    $('save').textContent = editing
      ? 'Save the change'
      : `Save this ${{ shot: 'shot', cross: 'cross', kick: 'kick', off: 'run' }[now.what]}`;
    $('cancel').hidden = !editing;
    $('missing').textContent = missing();
  }
  function press(kind, x, y) {
    const p = PLACE[kind](x, y),
      hold = (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
      at = { x: hold(p.x, 0, LENGTH), y: hold(p.y, -WIDTH / 2, WIDTH / 2) };
    if (kind === 'goal') Object.assign(now, { gx: hold(p.gx, -POST, POST), gz: hold(p.gz, 0, BAR) });
    else if (kind === 'half') Object.assign(now, at);
    else if (now.how !== 'goalkick' && (now.x === undefined || now.x2 !== undefined)) {
      Object.assign(now, at);
      delete now.x2;
      delete now.y2;
    } else Object.assign(now, { x2: at.x, y2: at.y });
    draw();
  }
  for (const id of ['from', 'goal']) {
    $(id).onclick = (e) => {
      const svg = e.target.closest('svg');
      if (!svg) return;
      hand[id] = null;
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      press(svg.dataset.kind, p.x, p.y);
    };
    $(id).onkeydown = (e) => {
      const svg = e.target.closest('svg'),
        way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!svg || (!way && e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      const kind = svg.dataset.kind,
        step = kind === 'goal' ? 0.2 : 2;
      hand[id] ??= SPOT[kind](kind === 'goal' ? { gx: 0, gz: 1.2 } : { x: 14, y: 0 });
      if (way) {
        hand[id] = [hand[id][0] + way[0] * step, hand[id][1] + way[1] * step];
        draw();
      } else press(kind, ...hand[id]);
    };
  }
  $('whats').onclick = (e) => {
    const { what } = e.target.dataset;
    if (!what || what === now.what) return;
    hand.from = hand.goal = null;
    now = fresh(what);
    draw();
    $('whats').querySelector('[aria-pressed=true]').focus();
  };
  $('hows').onclick = (e) => {
    const { how } = e.target.dataset;
    if (!how) return;
    now.how = how;
    if (how === 'penalty' || how === 'goalkick') {
      delete now.x;
      delete now.y;
    }
    draw();
    $('hows').querySelector('[aria-pressed=true]').focus();
  };
  $('ends').onclick = (e) => {
    const { end } = e.target.dataset;
    if (!end) return;
    now.end = end;
    draw();
    $('ends').querySelector('[aria-pressed=true]').focus();
  };
  $('minute').oninput = () => {
    typed = true;
  };
  async function keep() {
    try {
      await put('goalkeeper', { id: game.id, game });
    } catch {
      said('This browser does not keep the moments. Use a normal window, not a private one.');
    }
  }
  $('save').onclick = async () => {
    const m = readMoment({
      ...now,
      minute: $('minute').value,
      film: film.src && !typed ? film.currentTime : (editing?.film ?? null),
    });
    if (!m) return;
    if (editing) game.moments[game.moments.indexOf(editing)] = m;
    else game.moments.push(m);
    game.moments.sort((a, b) => a.minute - b.minute);
    said(`${editing ? 'Changed' : 'Saved'}: minute ${m.minute}, ${inWords(m)}.`);
    leave(m.what);
    await keep();
  };
  function leave(what) {
    editing = null;
    typed = false;
    hand.from = hand.goal = null;
    now = fresh(what);
    draw();
    list();
    clock();
  }
  $('cancel').onclick = () => {
    leave(now.what);
    said('Left as it was.');
  };

  // ---------- What is logged ----------
  const word = (l, k) => l.find(([x]) => x === k)?.[1].toLowerCase(),
    inWords = (m) =>
      [
        m.how === 'foot' && m.what === 'shot'
          ? 'shot'
          : WHAT[m.what].hows.length
            ? word(WHAT[m.what].hows, m.how)
            : WHAT[m.what].label.toLowerCase(),
        word(WHAT[m.what].ends, m.end),
      ].join(', ');
  function list() {
    const shots = game.moments.filter((m) => m.what === 'shot'),
      stops = shots.filter(saved).length;
    $('tally').textContent = `${shots.length} on target, ${stops} saved, ${shots.length - stops} in`;
    $('logNote').textContent = game.moments.length ? 'Press one to change it.' : 'Nothing yet.';
    $('list').innerHTML = game.moments
      .map(
        (m, i) =>
          `<li${m === editing ? ' class="on"' : ''}><b>${m.minute}'</b><button type="button" class="textlink" data-edit="${i}">${esc(inWords(m).replace(/^./, (c) => c.toUpperCase()))}</button><button type="button" class="textlink" data-drop="${i}" aria-label="Delete minute ${m.minute}, ${esc(inWords(m))}">×</button></li>`,
      )
      .join('');
  }
  $('list').onclick = async (e) => {
    const { edit, drop } = e.target.dataset;
    if (edit !== undefined) {
      editing = game.moments[edit];
      now = { ...editing };
      typed = true;
      $('minute').value = editing.minute;
      if (film.src && editing.film !== undefined) film.currentTime = editing.film;
      said('Change what is wrong, then save.');
      draw();
      list();
      $('form').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    if (drop !== undefined) {
      const [gone] = game.moments.splice(Number(drop), 1);
      said(`Deleted: minute ${gone.minute}, ${inWords(gone)}.`);
      if (gone === editing) leave(now.what);
      else list();
      await keep();
    }
  };

  // ---------- The film ----------
  /** The minute of the game at this moment of the film, once the kick-offs are marked. */
  function clock() {
    if (!film.src || typed) return;
    const n = game.kick[2] !== undefined && film.currentTime >= game.kick[2] ? 2 : 1;
    if (game.kick[n] === undefined || film.currentTime < game.kick[n]) return;
    $('minute').value = Math.min(
      130,
      (n === 2 ? game.half : 0) + 1 + Math.floor((film.currentTime - game.kick[n]) / 60),
    );
  }
  $('filmFile').onchange = () => {
    const [f] = $('filmFile').files;
    if (!f) return;
    film.src = URL.createObjectURL(f);
    film.hidden = $('kicks').hidden = false;
    $('noFilm').hidden = true;
    film.onerror = () => {
      film.removeAttribute('src');
      film.hidden = $('kicks').hidden = true;
      $('noFilm').hidden = false;
      said('This browser cannot play that file. MP4 films work in every browser.');
    };
    said(
      game.kick[1] === undefined
        ? 'Move the film to kick-off and press “First half starts here”.'
        : 'The film is back, and the minute follows it.',
    );
  };
  film.ontimeupdate = film.onseeked = clock;
  $('kicks').onclick = async (e) => {
    const n = Number(e.target.dataset.half);
    if (!n) return;
    if (n === 2 && film.currentTime <= (game.kick[1] ?? 0) + 600)
      return said('That is less than 10 minutes after the first kick-off. Move the film to the second one.');
    game.kick[n] = film.currentTime;
    typed = false;
    clock();
    said(`The ${n === 1 ? 'first' : 'second'} half starts at this moment of the film.`);
    await keep();
  };
  draw();
  list();
  said('Choose what happened, press where, choose how it ended, save.');
}
