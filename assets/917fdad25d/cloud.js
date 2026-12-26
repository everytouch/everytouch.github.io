// Clouds of dots on a canvas, one dot a kick, that can be pointed at. Used by the Real kicks page and the Your kick page.
import { $ } from './site.js';
import { createView } from './labview.js';
export const INK = '#edf2f7';
const SOFT = '#a3b3c2',
  DOT = '#4fd39a',
  PICK = '#ffd83d'; // yellow means chosen, and here that is the visitor's own kick
/** A cloud of dots that can be pointed at. put(w, h) gives [{ x, y, k }] and paints everything behind them. */
export function cloud(id, tip, all, put, say, top, strong = 0.55) {
  let near = null,
    dots = [];
  const canvas = $(id),
    view = createView(canvas, (ctx, w, h) => {
      ctx.font = '500 12.5px Archivo, Arial, sans-serif';
      dots = put(ctx, w, h);
      const r = w < 420 ? 2.6 : 3.4;
      ctx.globalAlpha = strong;
      ctx.fillStyle = DOT;
      for (const d of dots) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      const d = dots.find((q) => q.k === near);
      if (d) {
        ctx.beginPath();
        ctx.arc(d.x, d.y, r + 1.5, 0, 7);
        ctx.fillStyle = DOT;
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      top?.(ctx, w, h);
      $(tip).textContent = d ? say(all[d.k]) : 'Point at a dot to read it.';
    });
  canvas.onpointermove = canvas.onpointerdown = (e) => {
    let best = null,
      least = 26;
    for (const d of dots) {
      const far = Math.hypot(d.x - e.offsetX, d.y - e.offsetY);
      if (far < least) {
        least = far;
        best = d.k;
      }
    }
    if (best !== near) {
      near = best;
      view.draw();
    }
  };
  canvas.onpointerleave = () => {
    near = null;
    view.draw();
  };
  return view;
}
export const text = (ctx, s, x, y, align = 'center', color = SOFT) => {
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
    ctx.textAlign = 'left';
  },
  rule = (ctx, x, y, u, v, color = '#2a3848', wide = 1) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  };
/** The professionals' long kicks by lift and drag number, with the curve through them. mine() may give one more kick, [lift, drag, how sure of the drag], drawn on top. */
export const dragCloud = (id, tip, data, mine = () => null) =>
  cloud(
    id,
    tip,
    data.all,
    (ctx, w, h) => {
      const L = 40,
        X = (l) => L + (l / 0.42) * (w - L - 14),
        Y = (c) => h - 40 - (Math.min(0.45, Math.max(0, c)) / 0.45) * (h - 62),
        [a, b] = data.sum.drag;
      for (let c = 0; c <= 0.4001; c += 0.1) {
        rule(ctx, L, Y(c), w - 14, Y(c), c ? '#2a3848' : '#4a5d70');
        text(ctx, c ? c.toFixed(1) : '0', L - 8, Y(c) + 4, 'right');
      }
      for (let l = 0; l <= 0.4001; l += 0.1) text(ctx, l ? l.toFixed(1) : '0', X(l), h - 22);
      text(ctx, 'Push from the spin (lift number)', (L + w - 14) / 2, h - 3);
      text(ctx, 'Drag number', 2, 13, 'left');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const l = (i / 40) * 0.4;
        i ? ctx.lineTo(X(l), Y(a + b * l * l)) : ctx.moveTo(X(l), Y(a));
      }
      ctx.stroke();
      return data.all.map(([l, c], k) => ({ k, x: X(l), y: Y(c) }));
    },
    ([lift, cd]) => `Lift number ${lift.toFixed(2)}, drag number ${cd.toFixed(2)}.`,
    (ctx, w, h) => {
      const m = mine();
      if (!m) return;
      const x = 40 + (Math.min(0.42, Math.abs(m[0])) / 0.42) * (w - 54),
        Y = (c) => h - 40 - (Math.min(0.45, Math.max(0, c)) / 0.45) * (h - 62);
      rule(ctx, x, Y(m[1] - m[2]), x, Y(m[1] + m[2]), PICK, 2);
      ctx.beginPath();
      ctx.arc(x, Y(m[1]), 6, 0, 7);
      ctx.fillStyle = PICK;
      ctx.fill();
      ctx.strokeStyle = '#0f1722';
      ctx.lineWidth = 2;
      ctx.stroke();
    },
  );
