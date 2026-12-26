// The pitch and the heatmap, used by the match page, the corner map and the player page.
import { heatGrid } from './engine.js';
import { REPLAYS } from './clubs.js';
let pen;
/** How wide some text is on screen, in pixels, so a chart can leave room for its longest name. */
export const textWidth = (text, font = '750 12.5px Archivo, "Helvetica Neue", Arial, sans-serif') => {
  pen ??= document.createElement('canvas').getContext('2d');
  pen.font = font;
  return pen.measureText(text).width;
};
export const el = (name, attrs = {}, parent) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  parent?.append(n);
  return n;
};
// Heat runs from deep orange (a little) to pale yellow (the most), always getting lighter.
const STOPS = [
  [0, 214, 92, 20],
  [0.45, 245, 158, 32],
  [0.8, 255, 222, 84],
  [1, 255, 248, 205],
];
const RAMP = Array.from({ length: 256 }, (_, i) => {
  const f = i / 255,
    b = STOPS.findIndex((s) => s[0] >= f) || 1,
    [p, ...from] = STOPS[b - 1],
    [q, ...to] = STOPS[b],
    k = (f - p) / (q - p);
  return from.map((v, j) => v + (to[j] - v) * k);
});
export function createPitch(holder, label) {
  const box = document.createElement('div');
  box.className = 'pitch';
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 480;
  const back = el('svg', { viewBox: '-4 -4 128 88', 'aria-hidden': 'true', class: 'back' }),
    svg = el('svg', { viewBox: '-4 -4 128 88', role: 'img', 'aria-label': label });
  for (let i = 0; i < 12; i += 2) el('rect', { x: i * 10, y: -4, width: 10, height: 88, class: 'mown' }, back);
  svg.innerHTML =
    '<g class="lines"><rect width="120" height="80"/><path d="M60 0V80M0 18H18V62H0M120 18H102V62H120M0 30H6V50H0M120 30H114V50H120M0 36H-2V44H0M120 36H122V44H120M18 32A10 10 0 0 1 18 48M102 32A10 10 0 0 0 102 48"/><circle cx="60" cy="40" r="10"/></g>';
  box.append(back, canvas, svg);
  holder.append(box);
  const ctx = canvas.getContext('2d'),
    small = document.createElement('canvas');
  small.width = 60;
  small.height = 40;
  const sctx = small.getContext('2d');
  return {
    box,
    svg,
    canvas,
    /** Draw points as heat. Pass a fixed max to let the map build up over time. */
    heat(points, max) {
      this.picture(heatGrid(points), max);
    },
    /** Draw heat that is already worked out: 60 by 40 squares. */
    picture(g, max) {
      const top = max ?? g.max,
        img = sctx.createImageData(60, 40);
      g.values.forEach((v, i) => {
        const f = top ? Math.min(1, v / top) : 0;
        img.data.set([...RAMP[Math.round(f * 255)], f < 0.04 ? 0 : 240 * Math.min(1, f * 1.7) ** 0.9], i * 4);
      });
      sctx.putImageData(img, 0, 0);
      ctx.clearRect(0, 0, 720, 480);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(small, 0, 0, 720, 480);
    },
  };
}

/** A player's heatmap for one stat. The public edition only has a finished picture of where they touched the ball. */
export function drawPlayer(pitch, player, season, i, xg) {
  if (REPLAYS) {
    pitch.heat(
      (season < 0 ? player.points.flat() : player.points[season])
        .filter((q) => q[2] & (1 << i))
        .map(([x, y, , v]) => ({ x, y, value: xg ? v : 1 })),
    );
    return true;
  }
  const code = player.heat[season < 0 ? player.heat.length - 1 : season],
    values = code ? Array.from(code, (c) => c.charCodeAt(0) - 48) : [];
  pitch.picture({ values, max: 64 });
  return Boolean(code);
}
