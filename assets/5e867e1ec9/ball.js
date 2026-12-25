// The ball and the path it just took. Used on the match page, the corner map and the home page replay.
// The path is measured in screen time, not match time: at 20x it shows more of the match, so it stays on screen just as long.
import { el } from './pitch.js';
const point = (r, degrees) =>
    `${(r * Math.cos((degrees * Math.PI) / 180)).toFixed(3)} ${(r * Math.sin((degrees * Math.PI) / 180)).toFixed(3)}`,
  FIVE = [0, 1, 2, 3, 4].map((i) => i * 72 - 90);
export const PATCHES = [
  `M${FIVE.map((a) => point(0.37, a)).join('L')}Z`,
  ...FIVE.map(
    (a) =>
      `M${point(0.7, a)}L${point(0.84, a + 18)}L${point(1, a + 21)}A1 1 0 0 0 ${point(1, a - 21)}L${point(0.84, a - 18)}Z`,
  ),
].join('');
export const SEAMS = FIVE.map(
  (a) => `M${point(0.37, a)}L${point(0.7, a)}M${point(0.84, a + 18)}L${point(0.84, a + 54)}`,
).join('');
const STEPS = 64,
  UNIT = 10; // UNIT: canvas pixels per yard

export function createBall({ box, svg, canvas: heat }, tr, radius) {
  const canvas = document.createElement('canvas');
  canvas.width = 128 * UNIT;
  canvas.height = 88 * UNIT;
  canvas.className = 'balltrail';
  heat.after(canvas);
  const ctx = canvas.getContext('2d');
  const ball = el('g', { class: 'ball' }, svg),
    face = el('g', {}, ball);
  el('circle', { r: 1.22, class: 'rim' }, face);
  el('circle', { r: 1, class: 'leather' }, face);
  el('path', { d: PATCHES, class: 'patch' }, face);
  el('path', { d: SEAMS, class: 'seam' }, face);
  let spin = 0,
    was = null,
    off = [0, 0],
    drawn = 0;
  // At high speed the real path is a scribble, so follow its middle line.
  const at = (t, blur, from) => {
    if (!blur) return tr.ballAt(t);
    let x = 0,
      y = 0;
    for (const d of [-1, -0.6, -0.2, 0.2, 0.6, 1]) {
      const p = tr.ballAt(Math.max(from, t + d * blur));
      x += p[0] / 6;
      y += p[1] / 6;
    }
    return [x, y];
  };
  /** How far to move the ball so that it sits at the edge of a player's circle, on the side it is heading to, and the number stays readable. */
  const beside = (dx, dy, { r, dir }) => {
    const reach = r + radius * 0.6,
      d = Math.hypot(dx, dy);
    if (d >= reach) return [0, 0];
    const vx = dx + dir * 0.9,
      n = Math.hypot(vx, dy) || 1;
    return [(vx / n) * reach - dx, (dy / n) * reach - dy];
  };
  return {
    canvas,
    node: ball,
    size(r) {
      radius = r;
    },
    /** holder: the circle of the player on the ball, if there is one. Says whether the ball is still sliding into place. */
    draw(t, speed = 1, holder = null) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const over = t >= tr.duration;
      ball.style.display = over ? 'none' : '';
      if (over) return false;
      const kickOff = tr.data.match.periods.findLast((p) => t >= p.start)?.start ?? 0,
        blur = speed < 10 ? 0 : speed * 0.06,
        from = Math.max(kickOff, t - Math.min(30, Math.max(4, speed * 0.8)));
      const path = Array.from({ length: STEPS + 1 }, (_, i) => at(from + ((t - from) * i) / STEPS, blur, kickOff)),
        [x, y] = path[STEPS];
      ctx.setTransform(UNIT, 0, 0, UNIT, 4 * UNIT, 4 * UNIT);
      ctx.lineCap = 'round';
      for (const [color, extra] of [
        ['#0b2419', 0.55],
        ['#fff', 0],
      ]) {
        ctx.strokeStyle = color;
        for (let i = 1; i <= STEPS; i++) {
          ctx.lineWidth = radius * (0.08 + 0.82 * (i / STEPS) ** 1.5) + extra;
          ctx.beginPath();
          ctx.moveTo(...path[i - 1]);
          ctx.lineTo(...path[i]);
          ctx.stroke();
        }
      }
      if (was) spin += Math.max(-40, Math.min(40, (x - was) * 14));
      was = x; // it rolls the way it moves
      const ms = performance.now(),
        want = holder ? beside(x - holder.x, y - holder.y, holder) : [0, 0],
        k = ms - drawn > 400 ? 1 : 1 - Math.exp(-(ms - drawn) / 60);
      drawn = ms;
      off = off.map((v, i) => v + (want[i] - v) * k);
      ball.setAttribute(
        'transform',
        `translate(${(x + off[0]).toFixed(2)} ${(y + off[1]).toFixed(2)}) scale(${radius})`,
      );
      face.setAttribute('transform', `rotate(${spin.toFixed(0)})`);
      return Math.abs(want[0] - off[0]) + Math.abs(want[1] - off[1]) > 0.05;
    },
  };
}
