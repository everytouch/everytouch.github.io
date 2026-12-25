// A matchup's playbook: shows one play at a time, runs it step by step, and keeps the visitor's own notes in this browser.
import { $ } from './site.js';
const plays = [...document.querySelectorAll('[data-play]')],
  links = [...document.querySelectorAll('#plays a')],
  calm = matchMedia('(prefers-reduced-motion: reduce)'),
  near = matchMedia('(max-width: 760px)');
const pair = (text) => text.split(' ').map(Number),
  mix = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u],
  ease = (u) => (u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2);

/** One drawn play that can move. Step 0 is how everyone stands before it begins. */
function mover(box) {
  const svg = box.querySelector('svg'),
    ball = svg.querySelector('[data-ball]'),
    run = box.querySelector('[data-run]'),
    back = box.querySelector('[data-back]'),
    next = box.querySelector('[data-next]'),
    words = [...box.querySelectorAll('[data-steps]')].map((li) => [li, ...pair(li.dataset.steps)]);
  const moves = [...svg.querySelectorAll('[data-n]')].map((g) => ({
      g,
      n: Number(g.dataset.n),
      kind: g.dataset.do,
      who: g.dataset.who,
      from: pair(g.dataset.from),
      to: pair(g.dataset.to),
      bow: g.dataset.bow && pair(g.dataset.bow),
    })),
    last = Math.max(...moves.map((m) => m.n)),
    men = new Map(
      [...svg.querySelectorAll('[data-man]')].map((g) => [
        g.dataset.man,
        {
          g,
          home: g
            .getAttribute('transform')
            .match(/-?[\d.]+/g)
            .map(Number),
        },
      ]),
    );
  let at = 0,
    timer = 0,
    playing = false;
  const put = (g, [x, y]) => g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`),
    roll = ([x, y]) => {
      ball.setAttribute('cx', (x + 2).toFixed(2));
      ball.setAttribute('cy', (y - 1.9).toFixed(2));
    };
  /** Everything as it is after step n. */
  function set(n) {
    for (const { g, home } of men.values()) put(g, home);
    let b = pair(ball.dataset.ball);
    for (const m of moves)
      if (m.n <= n) {
        if (m.kind !== 'pass') {
          const p = men.get(m.who);
          if (p) put(p.g, m.to);
        }
        if (m.kind !== 'run') b = m.to;
      }
    roll(b);
    at = n;
    mark(n);
  }
  function mark(n) {
    svg.classList.toggle('going', n > 0);
    for (const m of moves) {
      m.g.classList.toggle('now', m.n === n);
      m.g.classList.toggle('done', m.n < n);
    }
    for (const g of svg.querySelectorAll('[data-badge]')) {
      g.classList.toggle('now', Number(g.dataset.badge) === n);
      g.classList.toggle('done', Number(g.dataset.badge) < n);
    }
    for (const [li, from, to] of words) li.classList.toggle('here', n >= from && n <= to);
    back.disabled = n === 0;
    next.disabled = n >= last;
  }
  const label = () => {
    run.textContent = playing ? 'Stop' : at >= last ? 'Run it again' : 'Run the play';
  };
  function go(n, then) {
    const now = moves.filter((m) => m.n === n),
      long = Math.max(...now.map((m) => Math.hypot(m.to[0] - m.from[0], m.to[1] - m.from[1]))),
      ms = Math.min(1500, Math.max(650, 420 + 30 * long));
    mark(n);
    at = n;
    label();
    if (calm.matches) {
      set(n);
      timer = setTimeout(then, 1300);
      return;
    }
    let from;
    const tick = (t) => {
      from ??= t;
      const u = Math.min(1, (t - from) / ms),
        e = ease(u);
      for (const m of now) {
        if (m.kind !== 'pass') {
          const p = men.get(m.who);
          if (p) put(p.g, mix(m.from, m.to, e));
        }
        if (m.kind !== 'run')
          roll(
            m.bow ? mix(mix(m.from, m.bow, u), mix(m.bow, m.to, u), u) : mix(m.from, m.to, m.kind === 'carry' ? e : u),
          );
      }
      timer = u < 1 ? requestAnimationFrame(tick) : setTimeout(then, 380);
    };
    timer = requestAnimationFrame(tick);
  }
  const halt = () => {
    cancelAnimationFrame(timer);
    clearTimeout(timer);
    playing = false;
    label();
  };
  run.onclick = () => {
    if (playing) {
      halt();
      set(at);
      return;
    }
    if (at >= last) set(0);
    playing = true;
    const on = () => (at < last && playing ? go(at + 1, on) : halt());
    on();
  };
  next.onclick = () => {
    halt();
    set(at);
    if (at < last) go(at + 1, halt);
  };
  back.onclick = () => {
    halt();
    set(Math.max(0, at - 1));
    label();
  };
  return {
    rest() {
      halt();
      set(0);
      label();
    },
  };
}
const movers = new Map(plays.filter((p) => p.querySelector('[data-run]')).map((p) => [p, mover(p)]));

function open(jump) {
  const now = plays.find((p) => `#${p.dataset.play}` === location.hash) ?? plays[0];
  for (const p of plays) {
    if (p !== now && !p.hidden) movers.get(p)?.rest();
    p.hidden = p !== now;
  }
  for (const a of links) {
    if (a.hash === `#${now.dataset.play}`) {
      a.setAttribute('aria-current', 'true');
      const row = $('plays');
      if (near.matches) row.scrollLeft = a.offsetLeft - row.offsetLeft - (row.clientWidth - a.offsetWidth) / 2;
    } else a.removeAttribute('aria-current');
  }
  const box = now.getBoundingClientRect();
  if (jump && (box.top < 60 || box.top > innerHeight * 0.6))
    $('plays').parentElement.scrollIntoView({ block: 'start' });
}
addEventListener('hashchange', () => open(true));
open(Boolean(location.hash));

// ---------- Your notes ----------
const box = $('notes'),
  key = `notes:${document.documentElement.dataset.id}`;
let wait;
try {
  box.value = localStorage.getItem(key) ?? '';
  $('notesBox').hidden = false;
} catch {
  /* This browser keeps nothing, so the box stays away. */
}
const keep = () => {
  try {
    if (box.value.trim()) localStorage.setItem(key, box.value);
    else localStorage.removeItem(key);
    $('saved').textContent = 'Saved in this browser only. Nobody else sees them.';
  } catch {
    $('saved').textContent = 'This browser is full, so the last change was not saved.';
  }
};
box.oninput = () => {
  $('saved').textContent = 'Saving…';
  clearTimeout(wait);
  wait = setTimeout(keep, 400);
};
addEventListener('pagehide', keep);
