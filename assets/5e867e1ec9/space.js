// Who controls the space: colors the pitch by the team that would get there first, for the goals of the tracked games.
import { $, getJSON, h, param, setParams, sorry } from './site.js';
import { esc } from './views.js';
import { control, drift, reach } from './physics.js';
import { createReel } from './reel.js';
import { dress, kits } from './discs.js';
import { el } from './pitch.js';
const games = await getJSON('data/reels.json').catch(() => {
    sorry($('spacepanel'));
    throw new Error('games');
  }),
  LONG = 105,
  WIDE = 68,
  NX = 60,
  NY = 40,
  PATCH = (LONG / NX) * (WIDE / NY),
  OPEN = ['vmax', 'tau'];
let file,
  men = [],
  map,
  picked = null,
  drawn = 0,
  asked = 0;
const small = document.createElement('canvas');
small.width = NX;
small.height = NY;
const sctx = small.getContext('2d'),
  rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const reel = createReel($('spacemap'), {
  pick(k) {
    picked = k;
    paint(true);
  },
  playing(on) {
    $('play').textContent = on ? 'Pause' : 'Play';
  },
  goal(i, g) {
    picked = g.who >= 0 ? g.who : null;
    drawn = 0;
    for (const b of $('goals').querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(Number(b.dataset.n) === i));
    $('when').max = ((g.size - 1) / 2.5).toFixed(1);
    $('atShot').hidden = true;
    if (file) {
      setParams({ goal: i || null });
      shot(g);
    }
  },
  frame(t, g) {
    $('when').value = t;
    const left = g.hit - t;
    $('whenText').textContent =
      Math.abs(left) < 0.05 ? 'The shot' : left > 0 ? `${left.toFixed(1)} s before` : `${(-left).toFixed(1)} s after`;
    if (performance.now() - drawn > 45) paint();
  },
});
const { box, svg, canvas } = reel.pitch,
  ctx = canvas.getContext('2d'),
  rings = el('g', { class: 'rings' });
svg.querySelector('.lines').after(rings);
box.classList.add('spacepitch');
const law = () => ({ vmax: Number($('vmax').value), tau: Number($('tau').value), moving: $('moving').checked }),
  meters = (list) => list.map((p) => ({ ...p, x: p.x * 0.875, y: p.y * 0.85 }));
/** The goal being attacked: the right one for the home team, the left one for the visitors. */
const right = (g) =>
    (g.side === 'home') !== Boolean(g.ownGoal && g.who >= 0 && g.players[g.who][1] === (g.side === 'home' ? 0 : 1)),
  inBox = (i, j, atRight) => {
    const x = (i + 0.5) * (120 / NX),
      y = (j + 0.5) * (80 / NY);
    return (atRight ? x > 102 : x < 18) && y > 18 && y < 62;
  };
function shares(m, g) {
  const all = [0, 0],
    area = [0, 0],
    own = new Map(),
    side = right(g);
  for (let j = 0; j < NY; j++)
    for (let i = 0; i < NX; i++) {
      const n = j * NX + i,
        s = m.lead[n] >= 0 ? 0 : 1;
      all[s]++;
      if (inBox(i, j, side)) area[s]++;
      own.set(m.first[n], (own.get(m.first[n]) ?? 0) + 1);
    }
  const part = ([a, b]) => a / (a + b);
  return { all: part(all), area: part(area), own: (k) => (own.get(k) ?? 0) * PATCH };
}

/** Colors the pitch. The color is stronger where a team would be there well before the other. */
function paint() {
  if (!file) return;
  drawn = performance.now();
  const g = reel.goal;
  men = reel.where();
  const l = law();
  map = control(meters(men), { ...l, long: LONG, wide: WIDE, nx: NX, ny: NY });
  const css = getComputedStyle(box),
    ink = ['--home', '--away'].map((k) => rgb(css.getPropertyValue(k).trim())),
    img = sctx.createImageData(NX, NY);
  map.lead.forEach((v, n) => {
    const c = ink[v >= 0 ? 0 : 1];
    img.data.set([...c, 40 + 150 * Math.min(1, Math.abs(v) / 0.9)], n * 4);
  });
  sctx.putImageData(img, 0, 0);
  ctx.clearRect(0, 0, 720, 480);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, 720, 480);
  const s = shares(map, g),
    who = picked === null ? null : men[picked];
  bar('all', s.all);
  bar('area', s.area);
  rings.replaceChildren();
  if (who) {
    for (const t of [1, 2, 3]) {
      const a = drift(t, l.tau),
        R = reach(t, l.vmax, l.tau),
        cx = who.x + (l.moving ? (who.vx * a) / 0.875 : 0),
        cy = who.y + (l.moving ? (who.vy * a) / 0.85 : 0);
      el(
        'ellipse',
        { cx: cx.toFixed(2), cy: cy.toFixed(2), rx: (R / 0.875).toFixed(2), ry: (R / 0.85).toFixed(2) },
        rings,
      );
      const n = el('text', { x: cx.toFixed(2), y: (cy - R / 0.85 - 0.7).toFixed(2) }, rings);
      n.textContent = `${t} s`;
    }
    $('pickedLine').innerHTML =
      `<b>${esc(who.name)}</b> would be first to <b>${Math.round(s.own(picked))}\u00a0m²</b> of grass, and is moving at ${Math.round(Math.hypot(who.vx, who.vy) * 3.6)}\u00a0km/h.`;
  } else $('pickedLine').textContent = 'Click a player to see how far they can get.';
}
function bar(id, home) {
  const a = Math.round(home * 100);
  $(`${id}Home`).textContent = `${a}%`;
  $(`${id}Away`).textContent = `${100 - a}%`;
  $(`${id}Bar`).style.setProperty('--a', `${home * 100}%`);
}
/** What the map says at the moment of the shot, next to what plain distance says. */
function shot(g) {
  const now = reel.time;
  reel.seek(g.hit);
  const l = law(),
    list = meters(reel.where()),
    me = g.who,
    at = (moving) => shares(control(list, { ...l, moving, long: LONG, wide: WIDE, nx: NX, ny: NY }), g),
    a = at(true),
    b = at(false),
    team = g.side === 'home' ? file.home : file.away,
    pct = (v) => Math.round((g.side === 'home' ? v : 1 - v) * 100);
  $('atShot').hidden = false;
  $('atShot').innerHTML =
    `At the shot, ${esc(team)} would have been first to <b>${pct(a.area)}%</b> of the penalty area.${me >= 0 && !g.ownGoal ? ` ${esc(g.scorer)} would have been first to <b>${Math.round(a.own(me))}\u00a0m²</b> of grass. Without counting how everyone was moving, it would look like ${Math.round(b.own(me))}\u00a0m².` : ''}`;
  reel.seek(now);
}
async function open(id, goal = 0) {
  const turn = ++asked;
  file = null;
  const f = await reel.open(id, { play: false }).catch(() => null);
  if (turn !== asked) return;
  if (!f) {
    sorry($('spacepanel'));
    return;
  }
  file = f;
  dress($('spacepanel'), kits(f.home, f.away));
  $('homeName').textContent = $('homeName2').textContent = f.home;
  $('awayName').textContent = $('awayName2').textContent = f.away;
  $('goals').replaceChildren(
    ...f.goals.map((g, n) =>
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            reel.pick(n);
          },
        },
        `${g.minute}' ${g.ownGoal ? `${g.scorer} (own goal)` : g.scorer}`,
      ),
    ),
  );
  [...$('goals').children].forEach((b, n) => {
    b.dataset.n = n;
  });
  $('gameLink').href = `/replay/?game=${f.id}`;
  $('guess').hidden = f.tracked !== 2 && f.id[0] !== 'a';
  reel.pick(goal < f.goals.length ? goal : 0, !matchMedia('(prefers-reduced-motion: reduce)').matches);
  paint();
}
$('play').onclick = () => reel.toggle();
$('when').oninput = () => {
  reel.seek(Number($('when').value));
  paint();
};
const say = () => {
  $('vmaxText').textContent =
    `${Number($('vmax').value).toFixed(1)}\u00a0m/s (${Math.round($('vmax').value * 3.6)}\u00a0km/h)`;
  $('tauText').textContent = `${Number($('tau').value).toFixed(2)} s`;
};
for (const id of OPEN)
  $(id).oninput = () => {
    say();
    if (file) {
      shot(reel.goal);
      paint();
    }
  };
$('moving').onchange = () => {
  if (file) paint();
};
$('own').onclick = () => {
  const mine = $('own').dataset.on === '1',
    b = $('own');
  $('vmax').value = mine ? b.dataset.paperVmax : b.dataset.vmax;
  $('tau').value = mine ? b.dataset.paperTau : b.dataset.tau;
  b.dataset.on = mine ? '' : '1';
  b.textContent = mine ? b.dataset.first : 'Back to the published numbers';
  say();
  if (file) {
    shot(reel.goal);
    paint();
  }
};
$('game').onchange = () => {
  setParams({ game: $('game').value, goal: null });
  open($('game').value);
};
const want = games.find((g) => g.id === param('game'))?.id ?? $('game').value;
$('game').value = want;
say();
open(want, Number(param('goal')) || 0);
