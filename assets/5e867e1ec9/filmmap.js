// A whole game on film with a live map beside it. The map shows every player, the ball and the touches at the moment the film shows.
// If the film cannot load, the map plays by itself. A page may leave out the touch counts, the moments and the timing buttons.
import { $ as find, h, color, getJSON, param, setParams, shirt, sorry } from './site.js';
import { createTracker, filmTurned, heatGrid, unpackMatch } from './engine.js';
import { createCornerMap } from './cornermap.js';
import { findAttacks, highlights, openDanger } from './danger.js';
import { createMoments, LEAD, tellClips } from './moments.js';
import { createNow } from './now.js';
import { createVideo } from './video.js';
import { matchLines } from './words.js';

const RECENT = 60,
  spare = {},
  $ = (id) => find(id) ?? (spare[id] ??= h('div')); // seconds that a touch stays marked, and a stand-in for each part that this page leaves out
/** Puts the game on the page. `open` names the open replay whose map goes with the film; without it the map comes from this computer's match file. */
export async function openFilm({ id, map: open }) {
  const [file, videos, danger] = await Promise.all([
    getJSON(open ? `data/replays/${open}.json` : `data/matches/${id}.json`),
    getJSON(open ? 'data/open-films.json' : 'data/videos.json'),
    getJSON('data/danger.json'),
  ]).catch(() => []);
  if (file) start(unpackMatch(file), open ? videos[id].film : videos[id], openDanger(danger));
  else sorry($('film'));
}

function start(data, shared, danger) {
  const tr = createTracker(data),
    { match } = data,
    clubs = { home: match.homeShort, away: match.awayShort },
    side = (p) => tr.player(p).side;
  const touches = tr.actions
    .filter((a) => a.stats?.touches)
    .map((a) => ({ t: a.t, x: a.x, y: a.y, playerId: a.playerId, side: side(a.playerId) }));
  const minute = (t) => {
    const [a, extra] = tr.clockAt(t).split('+');
    return extra ? `${a}+${parseInt(extra, 10) + 1}'` : `${parseInt(a, 10) + 1}'`;
  };
  let t = Math.min(tr.duration, Math.max(0, Number(param('t')) || 0)),
    playing = false,
    film = 'loading',
    follow = null,
    most = 1,
    target = null,
    asked = 0,
    last = performance.now(),
    wrote = -1; // film: loading, on or failed

  // ---------- Film and map ----------
  const map = createCornerMap(tr, { clubs, onPick: (p) => pick(p), touches: true }),
    now = createNow($('now'), tr, clubs, matchLines(tr));
  const waiting = h('div', { className: 'start' }, h('p', {}, 'Loading the film…'));
  const video = createVideo($('film'), {
    match,
    map,
    shared,
    start: waiting,
    seek: (x) => jump(x),
    play: () => {},
    toggle: () => toggle(),
    time: () => t,
    loopOn: () => {},
    ready: () => {
      film = 'on';
      $('help').textContent = '';
    },
    failed: () => {
      film = 'failed';
      waiting.replaceChildren(
        h('p', {}, 'The film did not load. Press Play to watch the map by itself, or '),
        h(
          'p',
          {},
          h(
            'a',
            { href: `https://www.youtube.com/watch?v=${shared.youtube}`, className: 'button bright' },
            'open the film on YouTube',
          ),
        ),
      );
      $('nudges').hidden = true;
    },
  });
  /** The film takes a moment to catch up after a jump, so wait for it before following it again. */
  function jump(to) {
    t = Math.min(tr.duration, Math.max(0, to));
    wrote = -1;
    if (film === 'on') {
      target = t;
      asked = performance.now();
      video.seek(t);
    }
  }
  const toggle = () => {
    if (film === 'on') {
      video.paused ? video.play() : video.pause();
    } else if (film === 'failed') {
      if (t >= tr.duration) t = 0;
      playing = !playing;
    }
  };
  /** Plays from a little before a moment, without crossing into the half before. */
  function goTo(m, from = m.t - LEAD) {
    jump(Math.max(match.periods.findLast((p) => m.t >= p.start).start, from));
    if (film === 'on') video.play();
    else playing = true;
    if ($('room').getBoundingClientRect().top < 0) $('room').scrollIntoView();
  }

  // ---------- Whose touches ----------
  function pick(p) {
    follow = p === follow ? null : p;
    most = follow ? heatGrid(tr.statPoints(follow, 'touches')).max : 1;
    $('follow').value = follow ?? '';
    setParams({ player: follow ?? '' });
    wrote = -1;
  }
  for (const s of ['home', 'away'])
    $('follow').append(
      h(
        'optgroup',
        { label: clubs[s] },
        ...tr.outfield
          .filter((p) => p.side === s)
          .map((p) => new Option([p.number, p.name].filter(Boolean).join(' '), p.id)),
      ),
    );
  $('follow').onchange = (e) => {
    follow = null;
    if (e.target.value) pick(Number(e.target.value));
    else pick(null);
  };
  const total = new Map(tr.outfield.map((p) => [p.id, touches.filter((q) => q.playerId === p.id).length])),
    top = Math.max(...total.values());
  const rows = new Map(
    tr.outfield.map((p) => {
      const n = h('b', {}, '0'),
        bar = h('i', {});
      bar.style.background = color(clubs[p.side]);
      return [
        p.id,
        {
          p,
          n,
          bar,
          button: h(
            'button',
            { type: 'button', onclick: () => pick(p.id) },
            h('span', {}, h('small', {}, p.number ?? ''), p.shortName),
            n,
            h('em', {}, bar),
          ),
        },
      ];
    }),
  );
  for (const s of ['home', 'away'])
    $('touches').append(
      h(
        'div',
        {},
        h('h3', {}, shirt(clubs[s], 18), clubs[s]),
        ...[...rows.values()]
          .filter((r) => r.p.side === s)
          .sort((a, b) => total.get(b.p.id) - total.get(a.p.id))
          .map((r) => r.button),
      ),
    );
  const clips = tellClips(tr, highlights(data, findAttacks(data, danger))),
    moments = createMoments($('moments'), tr, clubs, minute, clips, {
      play: (i) => goTo(clips[i], clips[i].from),
      go: goTo,
    });

  // ---------- Controls ----------
  $('time').max = tr.duration;
  $('time').oninput = (e) => jump(Number(e.target.value));
  $('play').onclick = toggle;
  $('full').onclick = () =>
    document.fullscreenElement
      ? document.exitFullscreen()
      : $('film')
          .firstChild.requestFullscreen?.()
          .catch(() => {
            $('help').textContent = 'This browser did not allow full screen.';
          });
  $('earlier').onclick = () => video.nudge(-1);
  $('later').onclick = () => video.nudge(1);
  const marks = data.goals.map((g) => {
    const b = h(
      'button',
      { type: 'button', title: `Watch from ${LEAD} seconds before this goal`, onclick: () => goTo(g) },
      shirt(clubs[g.side], 14),
      g.playerId ? tr.player(g.playerId).shortName : 'Own goal',
    );
    $('marks').append(b);
    return b;
  });
  const place = () => {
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
  };
  new ResizeObserver(place).observe($('marks'));
  document.addEventListener('keydown', (e) => {
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      $('room').offsetParent === null ||
      e.target.closest?.('input, select, button, a, [role=region]')
    )
      return;
    if (e.key === ' ') {
      e.preventDefault();
      toggle();
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      jump(t + (e.key === 'ArrowLeft' ? -5 : 5));
    }
  });
  addEventListener('hashchange', () => {
    if ($('room').offsetParent === null && film === 'on') video.pause();
  }); // leaving for “What worked”

  function numbers() {
    const n = new Map();
    for (const q of touches) {
      if (q.t > t) break;
      n.set(q.playerId, (n.get(q.playerId) ?? 0) + 1);
    }
    const on = tr.onBall(t)[0];
    for (const [p, r] of rows) {
      const v = n.get(p) ?? 0;
      r.n.textContent = v;
      r.bar.style.width = `${(v / top) * 100}%`;
      r.button.classList.toggle('onball', p === on);
      r.button.setAttribute('aria-pressed', String(p === follow));
    }
    const s = tr.scoreAt(t);
    $('score').textContent = `${s.home} – ${s.away}`;
  }
  function tick() {
    requestAnimationFrame(tick);
    const ms = performance.now(),
      gone = Math.min(0.2, (ms - last) / 1000);
    last = ms;
    if (film === 'on') {
      const shown = video.matchTime();
      if (target !== null && (Math.abs(shown - target) < 2.5 || ms - asked > 8000)) target = null;
      if (target === null) t = shown;
      playing = !video.paused;
    } else if (playing) {
      t = Math.min(tr.duration, t + gone);
      if (t >= tr.duration) playing = false;
    }
    if ($('room').offsetParent === null) return;
    const recent = touches.filter((q) => q.t <= t && q.t > t - RECENT && (follow === null || q.playerId === follow)),
      points = follow ? tr.statPoints(follow, 'touches', t) : [];
    map.draw(t, follow, {
      points,
      most,
      touches: recent,
      fade: false,
      turned: film !== 'failed' && filmTurned(t, match.periods, shared.firstHalf === 'left'),
      text: follow
        ? `${tr.player(follow).shortName}: ${points.length} touch${points.length === 1 ? '' : 'es'} so far`
        : `${recent.length} touch${recent.length === 1 ? '' : 'es'} in the last minute`,
    });
    now.draw(t, 1, playing);
    moments.draw(t);
    if (Math.abs(t - wrote) > 0.25 || wrote < 0) {
      wrote = t;
      $('time').value = t;
      numbers();
    }
    const label = playing ? 'Pause' : 'Play';
    if ($('play').textContent !== label) $('play').textContent = label;
  }
  const asked0 = Number(param('player'));
  if (tr.outfield.some((p) => p.id === asked0)) pick(asked0);
  place();
  requestAnimationFrame(tick);
  video.openAt(t);
}
