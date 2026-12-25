// Plays the goals of one tracked game on a small pitch: everyone's real place, the ball, and how fast the scorer is moving.
// The cuts come from engine/open_reels.mjs. Used on the home page, the Replays page and the Film Room.
import { h, getJSON } from './site.js';
import { createPitch, el } from './pitch.js';
import { createBall } from './ball.js';
import { createPeople, dress, kits } from './discs.js';
const HZ = 2.5,
  HOLD = 1.6; // a short rest on the last frame
export const loadGoals = (id) => getJSON(`data/goals/${id}.json`);
/** One line about how the goal came about. Only says what the data says. */
export const goalLine = (g) =>
  [
    g.move,
    g.distance === null ? '' : `shot from ${g.distance}\u00a0m`,
    g.near === null ? '' : `nearest opponent ${g.near}\u00a0m away`,
  ]
    .filter(Boolean)
    .join(', ');
/** on: { goal(i, g), frame(t, g), playing(on) } */
export function createReel(holder, on = {}) {
  const pitch = createPitch(holder, 'The goal, drawn from tracking data: every player and the ball'),
    { svg } = pitch,
    trail = el('polyline', { class: 'scorertrail' }, svg),
    calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  pitch.box.classList.add('reelpitch');
  let file = null,
    i = 0,
    g = null,
    spots = null,
    people = null,
    name = null,
    ball = null,
    t = 0,
    playing = false,
    rest = 0,
    running = false,
    last = 0,
    seen = true;
  const at = (k, time) => {
    const f = Math.max(0, Math.min(g.size - 1, time * HZ)),
      a = Math.floor(f),
      b = Math.min(g.size - 1, a + 1),
      n = g.players.length + 1,
      m = f - a;
    return [0, 1].map((c) => (spots[(a * n + k) * 2 + c] * (1 - m) + spots[(b * n + k) * 2 + c] * m) / 10);
  };
  const end = () => (g.size - 1) / HZ,
    shim = { ballAt: (time) => at(0, time), duration: Infinity, data: { match: { periods: [{ start: 0 }] } } };
  const speed = (time) => {
    const a = at(g.who + 1, time - 0.6),
      b = at(g.who + 1, time + 0.6);
    return (
      (Math.hypot((b[0] - a[0]) * 0.875, (b[1] - a[1]) * 0.85) /
        Math.max(0.4, Math.min(end(), time + 0.6) - Math.max(0, time - 0.6))) *
      3.6
    );
  };
  const unseen = (p, time) => p[4]?.some(([a, b]) => time * HZ >= a - 0.5 && time * HZ <= b + 0.5);
  function show(n) {
    i = (n + file.goals.length) % file.goals.length;
    g = file.goals[i];
    spots = new Int16Array(Uint8Array.from(atob(g.at), (c) => c.charCodeAt(0)).buffer);
    people?.node.remove();
    t = calm ? g.hit : 0;
    rest = 0;
    people = createPeople(
      pitch,
      g.players.map((p, k) => ({
        id: k,
        side: p[1] ? 'away' : 'home',
        number: p[0],
        name: p[2],
        shortName: p[2],
        goalkeeper: Boolean(p[3]),
      })),
      { r: 2.5, onPick: on.pick },
    );
    name = g.who < 0 ? null : people.label(g.who);
    if (ball) ball.node.before(people.node);
    else ball = createBall(pitch, shim, 1.6);
    draw();
    on.goal?.(i, g);
  }
  function draw() {
    people.draw(
      g.players.map((p, k) => {
        const [x, y] = at(k + 1, t);
        return { playerId: k, x, y, estimated: Boolean(unseen(p, t)) };
      }),
      { on: [g.who], chosen: g.who },
    );
    if (name) {
      const p = g.players[g.who],
        away = unseen(p, t);
      name.textContent = away ? p[2] : `${p[2]} ${Math.round(speed(t))}\u00a0km/h`;
      const from = Math.max(0, t - 3);
      trail.setAttribute(
        'points',
        Array.from({ length: 16 }, (_, j) =>
          at(g.who + 1, from + ((t - from) * j) / 15)
            .map((v) => v.toFixed(2))
            .join(),
        ).join(' '),
      );
    }
    const [bx, by] = at(0, t),
      close = g.players
        .map((_, k) => {
          const [x, y] = at(k + 1, t);
          return [Math.hypot(x - bx, y - by), k];
        })
        .sort((p, o) => p[0] - o[0])[0];
    ball.draw(t, 1, close[0] < 2.5 ? people.circle(close[1]) : null);
    on.frame?.(t, g);
  }
  function tick(ms) {
    if (!playing || !seen) {
      running = false;
      return;
    }
    requestAnimationFrame(tick);
    const gone = Math.min(0.1, (ms - last) / 1000);
    last = ms;
    if (t >= end()) {
      rest += gone;
      if (rest > HOLD) show(i + 1);
      return;
    }
    t = Math.min(end(), t + gone);
    draw();
  }
  const go = () => {
    on.playing?.(playing);
    if (playing && seen && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  };
  new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (file) go();
  }).observe(holder);
  return {
    async open(id, { play = !calm } = {}) {
      const next = await loadGoals(id);
      if (!next.goals.length) return null;
      file = next;
      dress(pitch.box, kits(file.home, file.away));
      playing = play;
      show(0);
      go();
      return file;
    },
    /** Jumps to a moment of the goal shown, and stops there. */
    seek(time) {
      playing = false;
      rest = 0;
      t = Math.max(0, Math.min(end(), time));
      draw();
      go();
    },
    get time() {
      return t;
    },
    get length() {
      return end();
    },
    get goal() {
      return g;
    },
    pitch,
    /** Everyone's place in yards and speed in meters per second at this moment. */
    where: () =>
      g.players.map((p, k) => {
        const [x, y] = at(k + 1, t),
          from = Math.max(0, t - 0.4),
          to = Math.min(end(), t + 0.4),
          a = at(k + 1, from),
          b = at(k + 1, to);
        return {
          k,
          x,
          y,
          vx: ((b[0] - a[0]) * 0.875) / (to - from),
          vy: ((b[1] - a[1]) * 0.85) / (to - from),
          side: p[1],
          name: p[2],
          keeper: Boolean(p[3]),
          unseen: Boolean(unseen(p, t)),
        };
      }),
    pick(n, play = true) {
      show(n);
      if (play) {
        t = 0;
        playing = true;
      }
      draw();
      go();
    },
    toggle() {
      playing = !playing;
      if (playing && t >= end()) t = 0;
      go();
    },
    get playing() {
      return playing;
    },
  };
}
/** Fills a showcase made by engine/pages_replays.mjs: the reel, its goals and the match numbers. */
export function createShowcase(root) {
  const part = (n) => root.querySelector(`[data-part="${n}"]`),
    button = part('play');
  const reel = createReel(part('pitch'), {
    playing: (on) => {
      button.textContent = on ? 'Pause' : 'Play';
    },
    goal(n, g) {
      part('score').textContent = `${g.score[0]} – ${g.score[1]}`;
      part('line').textContent = part('goals')
        ? goalLine(g)
        : `${g.minute}' ${g.ownGoal ? `${g.scorer} (own goal)` : g.scorer}. ${goalLine(g)}`;
      for (const b of part('goals')?.querySelectorAll('button') ?? [])
        b.setAttribute('aria-pressed', String(Number(b.dataset.n) === n));
    },
  });
  button.onclick = () => reel.toggle();
  return {
    async open(id, meta, options) {
      const f = await reel.open(id, options);
      if (!f) return;
      const { clubTag } = await import('./views.js');
      root.classList.add('ready');
      part('home').innerHTML = clubTag(f.home, 20);
      part('away').innerHTML = clubTag(f.away, 20);
      part('meta').textContent = meta;
      for (const a of root.querySelectorAll('[data-full]')) a.href = `/replay/?game=${f.id}`;
      if (part('goals'))
        part('goals').replaceChildren(
          ...f.goals.map((g, n) =>
            h(
              'li',
              {},
              h(
                'button',
                { type: 'button', onclick: () => reel.pick(n) },
                h('b', {}, `${g.minute}'`),
                h(
                  'span',
                  {},
                  g.ownGoal ? `${g.scorer} (own goal)` : g.scorer,
                  h(
                    'small',
                    {},
                    g.speed
                      ? `${goalLine({ ...g, near: null })}. Top speed ${Math.round(g.speed)}\u00a0km/h`
                      : goalLine({ ...g, near: null }),
                  ),
                ),
              ),
            ),
          ),
        );
      [...(part('goals')?.querySelectorAll('button') ?? [])].forEach((b, n) => {
        b.dataset.n = n;
        b.setAttribute('aria-pressed', String(!n));
      });
      const rows = [
        ['Distance run', f.stats.distance, (v) => `${v.toFixed(1)}\u00a0km`],
        ['Sprints', f.stats.sprints, String],
        ['Shots', f.stats.shots, String],
        ['Possession', f.stats.possession, (v) => `${v}%`],
      ];
      if (part('stats'))
        part('stats').innerHTML = rows
          .map(
            ([label, [a, b], text]) =>
              `<div><dt>${label}</dt><dd>${text(a)}</dd><i style="--a:${(a + b ? (a / (a + b)) * 100 : 50).toFixed(1)}%" aria-hidden="true"></i><dd>${text(b)}</dd></div>`,
          )
          .join('');
    },
  };
}
