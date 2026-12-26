// The tagging desk: follow the ball, pick who has it, press where. One press is one touch.
// A film from the visitor's own computer can play beside the pitch. It is opened in place and never uploaded.
import { $, param } from './site.js';
import { esc } from './views.js';
import { createPitch, el } from './pitch.js';
import { textOn } from './clubs.js';
import { TAGS, matchFromTags, readSquad } from './tagging.js';
import { FileProblem, clean } from './matchfile.js';
import { get, isMine, newId, put } from './locker.js';

const HALVES = ['', 'First half', 'Second half', 'Extra time, first half', 'Extra time, second half'],
  SIDES = ['home', 'away'],
  clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`,
  BASE = [0, 0, 2700, 5400, 6300],
  nameOf = new Map(TAGS.map(([k, label]) => [k, label]));
let desk = null;

// ---------- Before kick-off ----------
const stored = isMine(param('desk')) ? await get('tags', param('desk')).catch(() => null) : null;
if (stored) {
  // Numbers go into the page as they are, so they are made numbers first.
  for (const p of stored.desk.squad) p.no = Number(p.no);
  for (const g of stored.desk.tags) Object.assign(g, { no: Number(g.no), side: g.side === 'away' ? 'away' : 'home' });
  begin(stored.desk);
} else {
  $('setup').hidden = false;
  $('setup').onsubmit = (e) => {
    e.preventDefault();
    const [home, away] = [readSquad($('squadHome').value, 'home'), readSquad($('squadAway').value, 'away')];
    for (const [l, name] of [
      [home, $('nameHome').value || 'the home team'],
      [away, $('nameAway').value || 'the away team'],
    ])
      if (l.length < 7) {
        $('setupSaid').textContent =
          `Type at least 7 players for ${clean(name)}, one a line, each starting with the shirt number.`;
        return;
      }
    begin({
      id: newId(),
      home: clean($('nameHome').value) || 'Home',
      away: clean($('nameAway').value) || 'Away',
      colors: [$('colorHome').value, $('colorAway').value],
      date: $('date').value,
      competition: clean($('competition').value, 80),
      homeRight: document.querySelector('[name=ends]:checked').value === 'right',
      squad: [...home, ...away].map((p) => ({ ...p, name: clean(p.name, 40) })),
      changes: [],
      tags: [],
      ends: {},
      kick: {},
      half: 1,
      at: 0,
    });
  };
}

function begin(d) {
  desk = d;
  $('setup').hidden = true;
  $('desk').hidden = false;
  history.replaceState(null, '', `?desk=${desk.id}`);
  const film = $('film'),
    said = (text) => {
      $('deskSaid').textContent = text;
    };
  let side = 'home',
    no = null,
    kind = 'touch',
    typed = '',
    typedAt = 0,
    running = null, // when the clock was started, in real time
    waiting = null;

  // ---------- Time ----------
  const filmed = () => Boolean(film.src),
    /** The half and the seconds into it, from the film when there is one. */
    now = () => {
      if (filmed()) {
        const n = [4, 3, 2, 1].find((k) => desk.kick[k] !== undefined && film.currentTime >= desk.kick[k] - 0.01) ?? 0;
        return [n, n ? film.currentTime - desk.kick[n] : 0];
      }
      return [desk.half, desk.at + (running ? (performance.now() - running) / 1000 : 0)];
    };
  const hold = () => {
      [, desk.at] = now();
      running = null;
    },
    playing = () => (filmed() ? !film.paused : running !== null);
  function toggle() {
    if (filmed()) film.paused ? film.play() : film.pause();
    else if (running) hold();
    else running = performance.now();
    drawBar();
  }
  function jump(s) {
    if (filmed()) film.currentTime = Math.max(0, film.currentTime + s);
    else {
      const was = running;
      hold();
      desk.at = Math.max(0, desk.at + s);
      if (was) running = performance.now();
    }
  }
  function drawBar() {
    const [n, t] = now();
    $('clock').textContent = n ? clock(BASE[n] + t) : '–';
    $('half').textContent = n ? HALVES[n] : 'Before kick-off';
    $('play').textContent = playing() ? 'Pause' : filmed() ? 'Play' : t ? 'Go on' : 'Start the clock';
    const next = desk.kick[1] === undefined ? 1 : Math.min(4, Math.max(...Object.keys(desk.kick).map(Number)) + 1);
    $('mark').textContent = filmed() ? `${HALVES[next]} starts here` : `End the ${HALVES[desk.half].toLowerCase()}`;
    $('mark').hidden = filmed() ? next > 2 && desk.tags.every((g) => g.n < 2) : desk.half > 3;
  }
  $('play').onclick = toggle;
  $('back').onclick = () => jump(-5);
  $('on').onclick = () => jump(5);
  $('mark').onclick = () => {
    if (filmed()) {
      const n = desk.kick[1] === undefined ? 1 : Math.min(4, Math.max(...Object.keys(desk.kick).map(Number)) + 1),
        last = Math.max(0, ...Object.values(desk.kick));
      if (n > 1 && film.currentTime < last + 600) {
        said('That is less than 10 minutes after the half before it. Move the film to the next kick-off first.');
        return;
      }
      if (n > 1 && desk.ends[n - 1] === undefined)
        desk.ends[n - 1] = Math.max(0, ...desk.tags.filter((g) => g.n === n - 1).map((g) => g.t));
      desk.kick[n] = film.currentTime;
      said(`${HALVES[n]} starts at this moment of the film.`);
    } else {
      hold();
      desk.ends[desk.half] = desk.at;
      desk.half++;
      desk.at = 0;
      said(`${HALVES[desk.half]}. The teams have changed ends. Start the clock at kick-off.`);
    }
    keep();
    drawBar();
    drawPitch();
  };
  $('filmFile').onchange = () => {
    const f = $('filmFile').files[0];
    if (!f) return;
    if (film.src) URL.revokeObjectURL(film.src);
    hold();
    film.src = URL.createObjectURL(f);
    film.hidden = $('rateBox').hidden = false;
    $('noFilm').hidden = true;
    film.onerror = () => {
      film.removeAttribute('src');
      film.hidden = $('rateBox').hidden = true;
      $('noFilm').hidden = false;
      said('This browser cannot play that file. MP4 films work in every browser.');
      drawBar();
    };
    said(
      desk.kick[1] === undefined
        ? 'Move the film to kick-off, then press “First half starts here”.'
        : 'The film is back. Go on where you stopped.',
    );
    if (desk.tags.length && desk.kick[1] !== undefined) {
      const g = desk.tags.at(-1);
      film.currentTime = (desk.kick[g.n] ?? 0) + g.t;
    }
    drawBar();
  };
  $('rate').onchange = () => {
    film.playbackRate = Number($('rate').value);
  };
  film.onplay = film.onpause = film.onseeked = drawBar;

  // ---------- The pitch ----------
  const pitch = createPitch($('deskPitch'), 'The pitch from above. Press where the ball is.'),
    { svg, box } = pitch,
    layer = el('g', { class: 'tagged' }, svg),
    spot = el('circle', { r: 1.6, class: 'spot' }, svg),
    way = SIDES.map((_, i) =>
      el('text', { x: i ? 120 : 0, y: -1.2, class: 'dir', 'text-anchor': i ? 'end' : 'start' }, svg),
    );
  SIDES.forEach((s, i) => {
    $('desk').style.setProperty(`--${s}`, desk.colors[i]);
    $('desk').style.setProperty(`--${s}-ink`, textOn(desk.colors[i]));
  });
  spot.style.display = 'none';
  svg.setAttribute('tabindex', '0');
  function drawPitch() {
    const n = now()[0] || 1,
      right = desk.homeRight === (n % 2 === 1);
    way[1].textContent = `${right ? desk.home : desk.away} →`;
    way[0].textContent = `← ${right ? desk.away : desk.home}`;
    layer.replaceChildren();
    const last = desk.tags.filter((g) => g.n === n).slice(-7);
    last.forEach((g, i) => {
      const seen = 0.25 + (0.75 * (i + 1)) / last.length,
        before = last[i - 1];
      if (before)
        el(
          'line',
          {
            x1: before.x,
            y1: before.y,
            x2: g.x,
            y2: g.y,
            opacity: seen * 0.8,
            class: before.side === g.side ? '' : 'lost',
          },
          layer,
        );
      const dot = el('g', { class: g.side, opacity: seen }, layer);
      el('circle', { cx: g.x, cy: g.y, r: 2.3 }, dot);
      el('text', { x: g.x, y: g.y + 0.95, 'text-anchor': 'middle' }, dot).textContent = g.no;
    });
  }
  const place = (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return [Math.min(120, Math.max(0, p.x)), Math.min(80, Math.max(0, p.y))].map((v) => Math.round(v * 10) / 10);
  };
  svg.addEventListener('click', (e) => tag(...place(e)));
  let hand = [60, 40];
  svg.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[e.key];
    if (step) {
      hand = [Math.min(120, Math.max(0, hand[0] + step[0])), Math.min(80, Math.max(0, hand[1] + step[1]))];
      spot.setAttribute('cx', hand[0]);
      spot.setAttribute('cy', hand[1]);
      spot.style.display = '';
    } else if (e.key === 'Enter') tag(...hand);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
  svg.addEventListener('blur', () => {
    spot.style.display = 'none';
  });

  // ---------- One touch ----------
  function tag(x, y) {
    const [n, t] = now();
    if (!n) return said('Press “First half starts here” when the film is at kick-off.');
    if (no === null) return said('First pick who has the ball: press a number, or type it.');
    desk.tags.push({ n, t: Math.round(t * 10) / 10, side, no, x, y, kind });
    if (!filmed() && !running) said('The clock is standing still, so this touch gets the same time as the last one.');
    else said('');
    if (kind === 'goal') said(`Goal for ${side === 'home' ? desk.home : desk.away}.`);
    setKind('touch');
    drawAll();
    keep();
  }
  function undo() {
    const g = desk.tags.pop();
    if (!g) return;
    said(`Took back ${g.no}, ${nameOf.get(g.kind).toLowerCase()}.`);
    drawAll();
    keep();
  }
  $('undo').onclick = undo;
  function keep() {
    clearTimeout(waiting);
    waiting = setTimeout(() => {
      if (!filmed()) [, desk.at] = now();
      if (!filmed() && running) running = performance.now();
      put('tags', { id: desk.id, desk }).catch(() =>
        said('This browser does not keep the tags. Use a normal window, not a private one.'),
      );
    }, 400);
  }

  // ---------- Who and what ----------
  const onPitch = (s) => {
      const on = new Set(desk.squad.filter((p) => p.side === s && p.starts).map((p) => p.no));
      for (const c of desk.changes.filter((q) => q.side === s)) {
        on.delete(c.off);
        on.add(c.on);
      }
      return desk.squad.filter((p) => p.side === s && on.has(p.no));
    },
    bench = (s) => {
      const on = new Set(onPitch(s).map((p) => p.no)),
        gone = new Set(desk.changes.filter((q) => q.side === s).map((c) => c.off));
      return desk.squad.filter((p) => p.side === s && !on.has(p.no) && !gone.has(p.no));
    };
  function drawPeople() {
    for (const s of SIDES) {
      $(`people-${s}`).innerHTML = onPitch(s)
        .map(
          (p) =>
            `<button type="button" data-side="${s}" data-no="${p.no}" aria-pressed="${s === side && p.no === no}"><b>${p.no}</b><span>${esc(p.name.split(' ').at(-1) || '')}</span></button>`,
        )
        .join('');
      const spare = bench(s);
      $(`change-${s}`).hidden = !spare.length;
      $(`off-${s}`).innerHTML = onPitch(s)
        .map((p) => `<option value="${p.no}">${p.no} ${esc(p.name)}</option>`)
        .join('');
      $(`in-${s}`).innerHTML = spare.map((p) => `<option value="${p.no}">${p.no} ${esc(p.name)}</option>`).join('');
    }
  }
  const pick = (s, n) => {
    side = s;
    no = n;
    for (const b of document.querySelectorAll('.taggers button'))
      b.setAttribute('aria-pressed', b.dataset.side === s && Number(b.dataset.no) === n);
    for (const x of SIDES) $(`team-${x}`).classList.toggle('chosen', x === s);
  };
  for (const s of SIDES) {
    $(`people-${s}`).onclick = (e) => {
      const b = e.target.closest('button');
      if (b) pick(s, Number(b.dataset.no));
    };
    $(`swap-${s}`).onclick = () => {
      const [n, t] = now(),
        c = { n: n || 1, t, side: s, off: Number($(`off-${s}`).value), on: Number($(`in-${s}`).value) };
      if (!c.on || !c.off) return;
      desk.changes.push(c);
      if (side === s && no === c.off) no = c.on;
      said(`${c.on} on, ${c.off} off.`);
      drawAll();
      keep();
    };
  }
  $('kinds').innerHTML = TAGS.map(
    ([k, label, key]) =>
      `<button type="button" data-kind="${k}" aria-pressed="${k === 'touch'}">${label}${key ? ` <kbd>${key.toUpperCase()}</kbd>` : ''}</button>`,
  ).join('');
  const setKind = (k) => {
    kind = k;
    for (const b of $('kinds').children) b.setAttribute('aria-pressed', b.dataset.kind === k);
  };
  $('kinds').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) setKind(b.dataset.kind);
  };
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea')) return;
    if (/^\d$/.test(e.key)) {
      // Two digits typed quickly are one number.
      typed = performance.now() - typedAt < 900 ? typed + e.key : e.key;
      typedAt = performance.now();
      const has = (n) => onPitch(side).some((p) => p.no === n);
      if (has(Number(typed))) pick(side, Number(typed));
      else if (has(Number(e.key))) {
        typed = e.key;
        pick(side, Number(e.key));
      } else said(`${typed} is not on the pitch for ${side === 'home' ? desk.home : desk.away}.`);
      return;
    }
    const key = e.key.toLowerCase(),
      hit = TAGS.find(([, , k]) => k && k === key);
    if (hit) setKind(hit[0]);
    else if (key === 'h' || key === 'a') {
      const s = key === 'h' ? 'home' : 'away';
      pick(s, onPitch(s).some((p) => p.no === no) ? no : null);
    } else if (key === 'backspace' || key === 'z') undo();
    else if (key === ' ' && !e.target.closest?.('button, a, video')) toggle();
    else if (key === 'arrowleft') jump(-2);
    else if (key === 'arrowright') jump(2);
    else return;
    e.preventDefault();
  });

  // ---------- The list, the score and the end ----------
  function drawAll() {
    drawPeople();
    drawPitch();
    drawBar();
    pick(side, no);
    const goals = (s) =>
        desk.tags.filter((g) => (g.kind === 'goal' && g.side === s) || (g.kind === 'owngoal' && g.side !== s)).length,
      shots = (s) => desk.tags.filter((g) => ['shot', 'saved', 'goal'].includes(g.kind) && g.side === s).length;
    $('deskScore').textContent = `${desk.home} ${goals('home')}–${goals('away')} ${desk.away}`;
    $('deskCount').textContent =
      `${desk.tags.length.toLocaleString('en-US')} ${desk.tags.length === 1 ? 'touch' : 'touches'}, shots ${shots('home')}–${shots('away')}`;
    $('undo').disabled = !desk.tags.length;
    $('finish').disabled = desk.tags.length < 10;
    const who = (g) => desk.squad.find((p) => p.side === g.side && p.no === g.no);
    $('tagList').innerHTML = desk.tags
      .map((g, i) => ({ g, i }))
      .slice(-40)
      .reverse()
      .map(
        ({ g, i }) =>
          `<li><button type="button" class="textlink" data-go="${i}" title="Go to this moment">${clock(BASE[g.n] + g.t)}</button><i class="${g.side}">${g.no}</i><span>${esc(who(g)?.name ?? '')}</span><small>${nameOf.get(g.kind)}</small><button type="button" class="textlink" data-drop="${i}" aria-label="Delete this touch">×</button></li>`,
      )
      .join('');
  }
  $('tagList').onclick = (e) => {
    const { go, drop } = e.target.dataset;
    if (go !== undefined) {
      const g = desk.tags[go];
      if (filmed()) film.currentTime = (desk.kick[g.n] ?? 0) + g.t;
      else {
        hold();
        [desk.half, desk.at] = [g.n, g.t];
      }
      drawBar();
      drawPitch();
    }
    if (drop !== undefined) {
      desk.tags.splice(Number(drop), 1);
      drawAll();
      keep();
    }
  };
  $('finish').onclick = async () => {
    if (filmed()) film.pause();
    else hold();
    try {
      const file = matchFromTags(desk, desk.id);
      await put('tags', { id: desk.id, desk });
      await put('matches', { id: desk.id, file });
      // The film's kick-offs, so the clips page fits this film without asking again.
      try {
        if (Object.keys(desk.kick).length) localStorage.setItem(`film-${desk.id}`, JSON.stringify(desk.kick));
      } catch {}
      location.href = `/analysis/match/?game=${desk.id}`;
    } catch (e) {
      said(
        e instanceof FileProblem
          ? e.message
          : 'The match could not be saved in this browser. A private window often cannot keep anything.',
      );
    }
  };
  drawAll();
  box.classList.add('taggable');
  setInterval(drawBar, 250);
  said('Pick who has the ball, then press where they touch it.');
}
