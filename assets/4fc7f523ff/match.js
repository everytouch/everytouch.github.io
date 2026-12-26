import {
  $,
  h,
  club,
  lineColor,
  matchColors,
  getJSON,
  show,
  param,
  playerURL,
  setParams,
  shirt,
  statOptions,
  copyLink,
  sorry,
  whose,
} from './site.js';
import { createTracker, unpackMatch } from './engine.js';
import { createPitch, el } from './pitch.js';
import { createBall } from './ball.js';
import { createCornerMap } from './cornermap.js';
import { createPeople, dress, kits, readable } from './discs.js';
import { createRace } from './xgline.js';
import { createShots } from './shots.js';
import { createMoments, LEAD, tellClips } from './moments.js';
import { createWave } from './wave.js';
import { dangerousAt, findAttacks, highlights, openDanger } from './danger.js';
import { createNow } from './now.js';
import { matchLines } from './words.js';
import { heading, report } from './replay.js';
import { isMine, loadMine } from './locker.js';
import { openXG, rate } from './xg.js';

// A match with a page of its own names itself. The page for open replays (/replay/?game=…) reads the address.
const own = document.documentElement.dataset.id,
  asked = param('game') ?? '',
  mine = !own && isMine(asked),
  wanted = /^[wda]\w{3,12}$/.test(asked) ? asked : null,
  gone = () => {
    $('found').hidden = true;
    $('none').hidden = false;
  };
const [file, dangerMap, models] = await Promise.all([
  mine
    ? loadMine(asked).then((f) => f ?? 404)
    : own || wanted
      ? getJSON(own ? `data/matches/${own}.json` : `data/replays/${wanted}.json`).catch((e) =>
          /404/.test(e.message) ? 404 : null,
        )
      : 404,
  getJSON('data/danger.json').catch(() => null),
  own ? null : getJSON('data/xg.json').catch(() => null),
]);
if (file === 404) gone();
else if (file && dangerMap) {
  if (file.match.open) heading(file);
  const data = unpackMatch(file);
  // Most open games come without expected goals, so they get ours.
  if (models) rate(data, findAttacks(data, openDanger(dangerMap)), openXG(models, file.match.source));
  await start(data);
} else sorry($('stage'));

async function start(data) {
  const tr = createTracker(data),
    { match } = data,
    clubs = { home: match.homeShort, away: match.awayShort },
    SIDES = ['home', 'away'];
  const open = Boolean(match.open),
    videos = open ? {} : await getJSON('data/videos.json').catch(() => ({}));
  await document.fonts.load('600 10px Archivo').catch(() => {});
  const statOf = (key) => tr.stats.find((s) => s.key === key),
    asked = Number(param('player'));
  const when = Number(param('t')),
    state = {
      t: param('t') && when >= 0 ? Math.min(when, tr.duration) : tr.duration,
      playing: false,
      view: 'pitch',
      playerId: tr.outfield.some((p) => p.id === asked) ? asked : null, // nobody until the visitor picks someone
      stat: statOf(param('stat')) ? param('stat') : tr.tracked ? 'distance' : 'touches',
      heat: ['10', 'off'].includes(param('heat')) ? param('heat') : '',
    },
    RECENT = 600; // the last 10 minutes

  // ---------- Header ----------
  const score = $('score'),
    clock = $('clock'),
    scorers = { home: $('homeScorers'), away: $('awayScorers') };
  const minute = (t) => {
    const [m, extra] = tr.clockAt(t).split('+');
    return extra ? `${m}+${parseInt(extra, 10) + 1}'` : `${parseInt(m, 10) + 1}'`;
  };
  const scorer = (g) =>
    `${g.playerId ? tr.player(g.playerId).shortName : 'Own goal'}${g.ownGoal && g.playerId ? ' (own goal)' : ''}`;

  // ---------- Pitch, players and arrows ----------
  const pitch = createPitch($('stage'), 'The pitch from above: a numbered circle for every player, and the ball'),
    { svg } = pitch,
    dressed = dress(pitch.box, kits(clubs.home, clubs.away));
  svg.prepend(el('defs'));
  svg.firstChild.innerHTML = SIDES.map(
    (s) =>
      `<marker id="head-${s}" class="${s}" viewBox="-1 -1 8 8" refX="5" refY="3" markerWidth="2.2" markerHeight="2.2" markerUnits="userSpaceOnUse" orient="auto"><path class="head" d="M0 0L6 3L0 6z"/></marker>`,
  ).join('');
  // Whose color is whose, and which way they attack.
  SIDES.forEach((side, i) => {
    const g = el('g', { class: side }, svg);
    el('circle', { cx: i ? 118.9 : 1.1, cy: -2.1, r: 1.1, class: 'key' }, g);
    el('text', { x: i ? 116.8 : 3.2, y: -1.2, class: 'dir', 'text-anchor': i ? 'end' : 'start' }, g).textContent = i
      ? `← ${clubs.away}`
      : `${clubs.home} →`;
  });
  const routes = el('g', { class: 'routes' }, svg),
    moves = el('g', {}, svg),
    people = createPeople(pitch, data.players, { onPick: (id) => pickPlayer(id) }),
    ball = createBall(pitch, tr, 1.4),
    calm = matchMedia('(prefers-reduced-motion: reduce)').matches; // back to front, with the ball on top
  let R = 2.1;
  /** The circles keep about the same size on every screen, so the numbers stay readable. */
  function sizeUp() {
    const width = pitch.box.clientWidth;
    if (!width) return;
    R = Math.min(2.6, Math.max(1.7, (11.5 * 128) / width));
    people.size(R);
    ball.size(R * 0.66);
    drawnAt = -1;
  }
  const fading = () => state.playerId !== null && state.t < tr.duration,
    pace = () => (state.view === 'video' && video.loaded ? 1 : Number($('speed').value));
  /** Players and ball. Says whether anything is still gliding into place. */
  function drawPlay(t, ease) {
    const over = t >= tr.duration,
      story = over && state.playerId === null, // at full time, with nobody picked, the pitch shows the biggest attacks
      on = over ? [] : tr.onBall(t);
    routes.style.display = story ? '' : 'none';
    $('stage').classList.toggle('whole', story);
    people.node.style.display = story || !$('showBoxes').checked ? 'none' : '';
    const left = people.draw(over ? tr.usualPositions() : tr.positionsAt(t), {
      on,
      chosen: state.playerId,
      fade: fading(),
      ease: calm ? 1 : ease,
    });
    return ball.draw(t, pace(), $('showBoxes').checked ? people.circle(on[0]) : null) || left;
  }
  // On a phone the pitch is wider than the screen, so the view follows the ball. A finger on the pitch takes over for a few seconds.
  const camera = { x: null, free: 0 };
  for (const hand of ['pointerdown', 'wheel', 'touchstart'])
    $('stage').addEventListener(
      hand,
      () => {
        camera.free = performance.now() + 4000;
        camera.x = null;
      },
      { passive: true },
    );
  function follow(t, gone) {
    const box = $('stage'),
      room = box.scrollWidth - box.clientWidth,
      p = room > 2 && performance.now() > camera.free ? tr.ballAt(t) : null;
    if (!p) return;
    const goal = Math.min(room, Math.max(0, ((p[0] + 4) / 128) * box.scrollWidth - box.clientWidth / 2));
    camera.x =
      camera.x === null || Math.abs(goal - camera.x) > box.clientWidth
        ? goal
        : camera.x + (goal - camera.x) * (1 - Math.exp(-gone * 2.5));
    box.scrollLeft = camera.x;
  }
  function drawMoves(t) {
    const speed = pace();
    moves.replaceChildren();
    if (t >= tr.duration) return;
    // An arrow shows where the ball is going now; the trail behind the ball shows where it has been. Above 5x there is no time to read arrows, so only shots keep theirs.
    for (const m of tr.recentMoves(t, Math.max(4, speed * 0.8))) {
      if (m.type === 'Shot' ? m.age > Math.max(2, speed * 0.8) : speed > 5 || m.age > (m.duration ?? 1)) continue;
      const { side } = tr.player(m.playerId),
        dx = m.x2 - m.x,
        dy = m.y2 - m.y,
        long = Math.hypot(dx, dy),
        start = R + 0.4,
        stop = m.type === 'Shot' ? 0 : R + 0.6;
      if (long < start + stop + 1.5) continue; // an arrow runs from the edge of one circle to the edge of the next
      const at = {
          x1: m.x + (dx / long) * start,
          y1: m.y + (dy / long) * start,
          x2: m.x2 - (dx / long) * stop,
          y2: m.y2 - (dy / long) * stop,
        },
        g = el('g', { class: `move ${side} ${m.type}` }, moves);
      el('line', { ...at, class: 'halo' }, g);
      el('line', { ...at, 'marker-end': `url(#head-${side})` }, g);
    }
  }

  // ---------- Side panel ----------
  const has = (key) => ['possession', 'accuracy', 'passes', 'dangerous'].includes(key) || Boolean(statOf(key)),
    named = (key, usual) => (open && statOf(key)?.label) || usual;
  const cellButton = (row, content, onclick) => row.insertCell().append(h('button', { onclick }, ...content));
  const running = ['distance', 'sprints', 'top_speed'],
    listed = [...tr.stats.filter((s) => running.includes(s.key)), ...tr.stats.filter((s) => !running.includes(s.key))]; // running numbers first, where there are any
  const totalRows = new Map(
    listed.map((s) => {
      const row = $('totals').tBodies[0].insertRow();
      row.title = s.help;
      cellButton(row, [s.label], () => pickStat(s.key));
      return [s.key, { row, now: row.insertCell(), full: row.insertCell() }];
    }),
  );
  const boardRows = new Map(
    tr.outfield.map((p) => {
      const row = $('board').tBodies[0].insertRow();
      cellButton(row, [shirt(clubs[p.side]), p.shortName], () => pickPlayer(p.id));
      return [p.id, { row, now: row.insertCell() }];
    }),
  );
  // Charts use the colors of the circles on the pitch, unless one is too pale to see on white.
  const bars = readable(dressed, matchColors(clubs.home, clubs.away, lineColor)),
    compare = [
      ['Dangerous attacks', 'dangerous', 0, ''],
      ['Distance run', 'distance', 1, ' km'],
      ['Sprints', 'sprints', 0, ''],
      ['Top speed', 'top_speed', 1, ' km/h'],
      ['Possession', 'possession', 0, '%'],
      ['Expected goals', 'xg', 2, ''],
      ['Shots', 'shots', 0, ''],
      ['Shots on target', 'shots_on_target', 0, ''],
      ['Passes', 'passes', 0, ''],
      ['Pass accuracy', 'accuracy', 0, '%'],
      ['Chances created', 'chances_created', 0, ''],
      ['Corners', 'corners', 0, ''],
      ['Tackles', 'tackles', 0, ''],
      ['Interceptions', 'interceptions', 0, ''],
      ['Fouls', 'fouls', 0, ''],
    ]
      .filter(([, key]) => has(key))
      .map(([label, key, digits, unit]) => {
        const [a, b] = [h('b', {}), h('b', {})],
          [x, y] = bars.map((c) => {
            const i = h('i', {});
            i.style.background = c;
            return i;
          });
        $('teamsTab').append(
          h(
            'div',
            { className: 'versus' },
            a,
            h('span', {}, key === 'tackles' ? named(key, label) : label),
            b,
            h('div', {}, x, y),
          ),
        );
        return { key, digits, unit, a, b, x, y };
      });
  $('teamsTab').prepend(h('div', { className: 'versus names' }, club(clubs.home), club(clubs.away)));
  $('teamsTab').append(
    h(
      'p',
      { className: 'note' },
      `A dangerous attack gets the ball to a place where at least 1 attack in 20 ends in a goal. Possession is each team’s share of passes. Defending numbers leave out goalkeepers.${tr.tracked ? ' A sprint is faster than 25 km/h.' : ''}`,
    ),
  );
  for (const r of document.querySelectorAll('[name=tab]'))
    r.onchange = () => {
      for (const t of ['momentsTab', 'playerTab', 'everyoneTab', 'teamsTab']) $(t).hidden = t !== r.value;
    };
  const openTab = (name) => document.querySelector(`[name=tab][value=${name}]`).click();

  // What the heatmap shows: the picked player's match so far, or their last 10 minutes, each on a fixed scale.
  const heatPoints = (t) =>
    state.playerId === null || state.heat === 'off'
      ? []
      : tr.statPoints(state.playerId, state.stat, t, state.heat === '10' ? t - RECENT : -1);
  let order = '',
    fullMax = 0,
    drawnAt = -1,
    textAt = 0,
    last = performance.now(),
    wide = 0,
    moving = true;
  function drawText(t) {
    const picked = state.playerId,
      stat = statOf(state.stat),
      s = tr.scoreAt(t);
    score.textContent = `${s.home} – ${s.away}`;
    clock.textContent = t >= tr.duration ? 'Full time' : tr.clockAt(t);
    for (const side of SIDES) {
      const text = data.goals
        .filter((g) => g.side === side && g.t <= t)
        .map((g) => `${scorer(g)} ${minute(g.t)}`)
        .join(', ');
      if (scorers[side].textContent !== text) scorers[side].textContent = text;
    }
    if (picked !== null) {
      const now = tr.totalsAt(picked, t),
        full = tr.totalsAt(picked);
      for (const [key, r] of totalRows) {
        r.now.textContent = show(now[key], statOf(key));
        r.full.textContent = show(full[key], statOf(key));
        r.row.className = key === state.stat ? 'on' : '';
      }
    }
    const board = tr.leaderboard(state.stat, t),
      ids = board.map((b) => b.player.id).join();
    for (const b of board) {
      const r = boardRows.get(b.player.id);
      r.now.textContent = show(b.value, stat);
      r.row.className = b.player.id === picked ? 'on' : '';
    }
    if (ids !== order) {
      order = ids;
      const focus = $('board').contains(document.activeElement) ? document.activeElement : null;
      $('board').tBodies[0].append(...board.map((b) => boardRows.get(b.player.id).row));
      focus?.focus({ preventScroll: true });
    }
    const teams = tr.teamsAt(t),
      dangerous = dangerousAt(attacks, t);
    for (const x of SIDES) teams[x].dangerous = dangerous[x];
    for (const c of compare) {
      const [a, b] = SIDES.map((x) => teams[x][c.key]),
        sum = a + b;
      c.a.textContent = a.toFixed(c.digits) + c.unit;
      c.b.textContent = b.toFixed(c.digits) + c.unit;
      c.x.style.width = `${sum ? (a / sum) * 100 : 50}%`;
      c.y.style.width = `${sum ? (b / sum) * 100 : 50}%`;
    }
  }
  function changed() {
    const p = state.playerId === null ? null : tr.player(state.playerId),
      stat = statOf(state.stat);
    fullMax = p ? tr.heatMax(p.id, state.stat, state.heat === '10' ? RECENT : 0) : 1;
    $('player').value = p?.id ?? '';
    $('stat').value = state.stat;
    $('recent').value = state.heat;
    $('nobody').hidden = Boolean(p);
    $('who').hidden = $('totals').parentElement.hidden = !p;
    if (p)
      $('who').replaceChildren(
        shirt(clubs[p.side], 40),
        h(
          'div',
          {},
          open
            ? h('b', {}, p.name)
            : h(
                'a',
                { href: `${playerURL(p)}?season=${file.match.league}-${file.match.season}&stat=${state.stat}` },
                p.name,
              ),
          h('p', {}, [p.number, p.position].filter(Boolean).join(', ')),
        ),
      );
    $('boardHead').textContent = stat.label;
    $('boardNote').textContent = `${stat.help} Updates as the match plays.`;
    setParams(p ? { player: String(p.id), stat: state.stat, heat: state.heat } : { player: '', stat: '', heat: '' });
    drawnAt = -1;
  }
  /** Picks a player, or lets go of them when they are pressed again. */
  const pickPlayer = (pid) => {
      const id = pid === '' ? null : Number(pid);
      state.playerId = id === state.playerId ? null : id;
      changed();
      if (state.playerId !== null && !$('momentsTab').hidden) openTab('playerTab');
    },
    pickStat = (key) => {
      state.stat = key;
      changed();
    };

  // ---------- Controls ----------
  for (const side of SIDES)
    $('player').append(
      h(
        'optgroup',
        { label: clubs[side] },
        ...tr.outfield
          .filter((p) => p.side === side)
          .map((p) => new Option([p.number, p.name].filter(Boolean).join(' '), p.id)),
      ),
    );
  statOptions($('stat'), tr.stats);
  $('player').onchange = (e) => pickPlayer(e.target.value);
  $('stat').onchange = (e) => pickStat(e.target.value);
  $('recent').onchange = (e) => {
    state.heat = e.target.value;
    changed();
  };
  $('time').max = tr.duration;
  const marks = data.goals.map((g) => {
    const m = h(
      'button',
      {
        onclick: () => {
          stopReel();
          goTo(g);
        },
        title: `Watch from ${LEAD} seconds before this goal`,
      },
      shirt(clubs[g.side], 14),
      `${g.playerId ? tr.player(g.playerId).shortName : 'Own goal'}${g.ownGoal ? ' (og)' : ''}`,
    );
    $('marks').append(m);
    return m;
  });
  function placeMarks() {
    const ends = [],
      width = $('marks').clientWidth;
    marks.forEach((m, i) => {
      const w = m.offsetWidth,
        x = Math.min(width - w, Math.max(0, (data.goals[i].t / tr.duration) * width - 7));
      let r = ends.findIndex((e) => e < x);
      if (r < 0) r = ends.length;
      ends[r] = x + w + 6;
      m.style.left = `${x}px`;
      m.style.top = `${r * 21}px`;
    });
    $('marks').style.height = `${ends.length * 21}px`;
  }
  new ResizeObserver(placeMarks).observe($('marks'));
  new ResizeObserver(() => {
    if (pitch.box.clientWidth !== wide) {
      wide = pitch.box.clientWidth;
      sizeUp();
    }
  }).observe(pitch.box);
  // ---------- What mattered: the attacks that came closest, the wave under the pitch and the list beside it ----------
  const attacks = findAttacks(data, openDanger(dangerMap)),
    clips = tellClips(tr, highlights(data, attacks)),
    goalClips = clips.map((c, i) => (c.goal ? i : -1)).filter((i) => i >= 0),
    lines = matchLines(tr),
    now = createNow($('now'), tr, clubs, lines, () =>
      state.playerId === null
        ? 'The lines are the ball’s path in the biggest attacks. Press one to watch it.'
        : `Circles show where everyone usually was, and the glow shows where ${tr.player(state.playerId).shortName} was on this stat.`,
    ),
    map = createCornerMap(tr, { clubs, onPick: (id) => pickPlayer(id) }),
    race = has('xg') ? createRace($('race'), tr, [clubs.home, clubs.away], bars, (t) => seek(t)) : { draw() {} },
    shots = createShots($('shots'), tr, clubs),
    moments = createMoments($('momentsTab'), tr, clubs, minute, clips, {
      play: (i) => playReel([i]),
      go: (m) => {
        stopReel();
        goTo(m);
      },
    });
  const total = dangerousAt(attacks),
    said = `${whose(clubs.home)} attacks point up, ${whose(clubs.away)} down. Taller came closer to a goal.`,
    count = (n) => `${n} dangerous ${n === 1 ? 'attack' : 'attacks'}`,
    verdict = `${clubs.home} had ${count(total.home)}, ${clubs.away} ${total.away}.`;
  const tell = (t) => {
    const near =
        t === null ? null : attacks.filter((k) => Math.abs(k.peak.t - t) < 45).sort((a, b) => b.best - a.best)[0],
      clip = near && clips.find((c) => c.attack === near);
    $('waveText').replaceChildren(
      ...(near
        ? [
            h('b', {}, minute(near.peak.t)),
            ` ${clubs[near.side]}: ${clip?.text ?? `${tr.player(near.peak.playerId).shortName} on the ball`}`,
          ]
        : [h('b', {}, verdict), ` ${said} `, h('a', { href: '/danger/' }, 'How this works')]),
    );
  };
  tell(null);
  const wave = createWave(
    $('waveHolder'),
    $('time'),
    { attacks, clips, goals: data.goals, match, colors: bars, names: [clubs.home, clubs.away] },
    {
      seek: (t) => {
        stopReel();
        seek(t);
      },
      hint: tell,
    },
  );
  // The ball's path in each of those attacks, for the pitch at full time.
  clips.forEach((c, i) => {
    if (!c.attack) return;
    const flip = (x, y) => (c.side === 'home' ? [x, y] : [120 - x, 80 - y]),
      acts = c.attack.acts.filter((a) => a.t <= c.t + 0.01).slice(-6),
      last = acts.at(-1),
      points = acts.map((a) => flip(a.x, a.y));
    if (c.goal) points.push(flip(120, 40));
    else if (last?.type === 'Shot' && last.x2 !== undefined) points.push(flip(last.x2, last.y2));
    const at = points.map((q) => q.map((v) => v.toFixed(1)).join()).join(' '),
      g = el('g', { class: `route ${c.side}${c.goal ? ' scored' : ''}` }, routes),
      [x, y] = flip(last.x, last.y);
    el('polyline', { points: at, class: 'halo' }, g);
    el('polyline', { points: at, class: 'line' }, g);
    el('circle', { cx: x, cy: y, r: c.goal ? 1.5 : 1 }, g);
    el('polyline', { points: at, class: 'hit' }, g);
    el('title', {}, g).textContent = `${minute(c.t)} ${c.text}`;
    g.addEventListener('click', () => playReel([i]));
  });
  const setPlaying = (on) => {
      state.playing = on;
      drawnAt = -1;
      $('play').textContent = on ? 'Pause' : state.t > 0 && state.t < tr.duration ? 'Play on' : 'Play the match';
      video.showPlaying(on);
    },
    usingVideo = () => state.view === 'video' && video.linked;
  // The highlights: a list of clips, played one after the other.
  let reel = [],
    playingClip = -1;
  const LABELS = { reel: `Watch the highlights`, goals: 'Goals only' },
    lasts = (list) => {
      const s = Math.round(list.reduce((n, i) => n + clips[i].to - clips[i].from, 0));
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
  function playClip(i) {
    playingClip = i;
    if (i === undefined) {
      const whole = reel.length > 1;
      stopReel();
      if (whole) seek(tr.duration);
      else setPlaying(false);
      return;
    }
    goTo({ t: clips[i].t }, clips[i].from);
  }
  function playReel(list) {
    stopReel();
    reel = [...list];
    if (list.length > 1)
      $(list.length === goalClips.length && list.length < clips.length ? 'goals' : 'reel').textContent = 'Stop';
    $('speed').value = '1';
    playClip(reel[0]);
  }
  function stopReel() {
    reel = [];
    playingClip = -1;
    $('reel').replaceChildren(LABELS.reel, h('small', {}, lasts(clips.map((_, i) => i))));
    $('goals').textContent = LABELS.goals;
  }
  for (const [id, list] of [
    ['reel', clips.map((_, i) => i)],
    ['goals', goalClips],
  ]) {
    $(id).disabled = false;
    $(id).hidden = !list.length || (id === 'goals' && list.length === clips.length);
    $(id).onclick = () => {
      if ($(id).textContent === 'Stop') {
        stopReel();
        if (state.view === 'video' && video.loaded) video.pause();
        else setPlaying(false);
      } else playReel(list);
    };
  }
  stopReel();
  /** Moves the reel on when a clip has run its length. */
  const nextClip = () => {
    if (playingClip >= 0 && state.t > clips[playingClip].to) playClip(reel[reel.indexOf(playingClip) + 1]);
  };
  const toggle = () => {
    if (state.view === 'video' && video.loaded) {
      video.paused ? video.play() : video.pause();
      return;
    }
    if (!state.playing && state.t >= tr.duration) state.t = 0;
    setPlaying(!state.playing);
  };
  const video = open
    ? {
        linked: false,
        loaded: false,
        paused: true,
        floating: false,
        showPlaying() {},
        pause() {},
        turned: () => false,
        share: () => ({}),
      }
    : (await import('./video.js')).createVideo($('videoView'), {
        match,
        map,
        shared: /^[\w-]{11}$/.test(param('yt') ?? '')
          ? {
              ...videos[match.id],
              youtube: param('yt'),
              firstHalf: param('turn') ?? videos[match.id]?.firstHalf,
              points: (param('sync') ?? '')
                .split('_')
                .map((q) => q.split('-').map(Number))
                .filter((q) => q.length === 2 && q.every((n) => n >= 0))
                .map(([v, t]) => ({ v, t })),
            }
          : videos[match.id],
        seek: (t) => seek(t),
        play: (on) => {
          if (on) $('speed').value = '1';
          setPlaying(on);
        },
        toggle,
        time: () => state.t,
        turned: () => {
          drawnAt = -1;
        },
        loopOn: (w) => loop(w),
      });
  function seek(t) {
    t = Math.min(tr.duration, Math.max(0, t));
    if (usingVideo()) {
      video.seek(t);
      drawnAt = -1;
    } else {
      state.t = t;
      if (t >= tr.duration) setPlaying(false);
    }
  }
  /** Plays from a little before a moment, without crossing into the half before. */
  function goTo(m, from = m.t - LEAD) {
    const kickOff = match.periods.findLast((p) => m.t >= p.start).start;
    seek(Math.max(kickOff, from));
    if (state.view === 'video' && video.loaded) video.play();
    else setPlaying(true);
    if ($('stagepanel').getBoundingClientRect().top < -200)
      $('stagepanel').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  }
  $('play').onclick = toggle;
  $('speed').onchange = () => {
    drawnAt = -1;
  };
  $('end').onclick = () => {
    stopReel();
    seek(tr.duration);
  };
  for (const [box, parts] of [
    ['showBoxes', [people.node]],
    ['showMoves', [moves, ball.canvas]],
  ])
    $(box).onchange = (e) => {
      parts.forEach((n) => {
        n.style.display = e.target.checked ? '' : 'none';
      });
      drawnAt = -1;
    };
  for (const r of document.querySelectorAll('[name=view]'))
    r.onchange = () => {
      const v = r.value === 'video';
      state.view = r.value;
      $('videoView').hidden = !v;
      (v ? $('videoView').firstChild : $('stage')).after($('now'));
      $('stage').hidden = $('layers').hidden = $('estimate').hidden = v;
      stopReel();
      setPlaying(false);
      drawnAt = -1;
      setParams({ view: v ? 'video' : '' });
      if (v) {
        if (state.t >= tr.duration) state.t = 0;
        video.open();
      } else video.pause();
    };
  $('share').onclick = () =>
    copyLink($('share'), {
      player: state.playerId ?? '',
      stat: state.playerId === null ? '' : state.stat,
      heat: state.playerId === null ? '' : state.heat,
      t: Math.round(state.t),
      view: state.view === 'video' ? 'video' : '',
      ...(state.view === 'video' ? video.share() : {}),
    });
  // Space plays and pauses, arrows move 5 seconds, unless the visitor is using a control.
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, button, a, video, [role=region]'))
      return;
    if (e.key === ' ') {
      e.preventDefault();
      toggle();
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      stopReel();
      seek(state.t + (e.key === 'ArrowLeft' ? -5 : 5));
    }
  });

  function tick() {
    const ms = performance.now(),
      gone = (ms - last) / 1000;
    last = ms;
    if (usingVideo()) {
      state.t = video.matchTime();
      if (state.playing === video.paused) setPlaying(!video.paused);
      nextClip();
    } else if (state.view === 'video' && video.loaded) {
      if (state.playing === video.paused) setPlaying(!video.paused);
    } else if (state.playing) {
      state.t = Math.min(tr.duration, state.t + gone * Number($('speed').value));
      if (state.t >= tr.duration) setPlaying(false);
      nextClip();
    }
    $('speed').disabled = state.view === 'video' && video.loaded;
    if (state.view === 'pitch' && (moving || state.t !== drawnAt))
      moving = drawPlay(state.t, tr.tracked && state.playing ? 1 : 1 - Math.exp(-Math.min(0.1, gone) * 10));
    if (state.t !== drawnAt) {
      if (state.view === 'pitch') {
        drawMoves(state.t);
        if (state.t < tr.duration) follow(state.t, Math.min(0.1, gone));
      }
      if (state.view === 'video' || video.floating) {
        const s = statOf(state.stat),
          p = state.playerId === null ? null : tr.player(state.playerId);
        const points = heatPoints(state.t),
          n = points.reduce((sum, q) => sum + q.value, 0);
        map.draw(state.t, p?.id ?? null, {
          points,
          most: fullMax,
          text:
            p && state.heat !== 'off'
              ? `${p.shortName}: ${show(n, s)} ${s.label.toLowerCase()}${state.heat === '10' ? ', last 10 min' : ''}`
              : '',
          fade: Boolean(p),
          speed: pace(),
          turned: video.turned(state.t),
        });
      }
      $('time').value = state.t;
      $('time').setAttribute('aria-valuetext', state.t >= tr.duration ? 'Full time' : tr.clockAt(state.t));
      wave.draw(state.t, playingClip);
      race.draw(state.t);
      shots.draw(state.t);
      moments.draw(state.t);
      if (ms - textAt > 100 || !state.playing || drawnAt < 0) {
        if (state.view === 'pitch') pitch.heat(heatPoints(state.t), fullMax);
        drawText(state.t);
        textAt = ms;
      }
      drawnAt = state.t;
    }
    now.draw(state.t, pace(), state.playing);
  }
  let run = 0;
  function loop(w) {
    const mine = ++run,
      next = () => {
        if (mine !== run) return;
        tick();
        w.requestAnimationFrame(next);
      };
    w.requestAnimationFrame(next);
  }
  changed();
  if (state.playerId !== null) openTab('playerTab');
  placeMarks();
  sizeUp();
  loop(window);
  $('stage').scrollLeft = ($('stage').scrollWidth - $('stage').clientWidth) / 2;
  if (open) {
    report(tr, clubs, minute, {
      play: (g) => {
        playReel([clips.findIndex((c) => c.goal === g)]);
        $('stagepanel').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
      },
      follow: (id) => {
        pickPlayer(id);
        $('stagepanel').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
      },
    });
    if (param('goals') && goalClips.length) playReel(goalClips);
    else if (param('play')) $('reel').click();
  }
  if (!open && param('view') === 'video') document.querySelector('[name=view][value=video]').click();
}
