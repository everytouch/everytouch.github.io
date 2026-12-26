// The goalkeeper pages' pictures: the goal, the half of the pitch in front of it, and the whole pitch. All in metres.
// The goal and the half are seen from the pitch, facing the goal, so left on one is left on the other.
import { BAR, LENGTH, POST, WIDTH, saved } from './goalkeeper.js';
import { esc } from './views.js';

const f = (n) => Number(n.toFixed(2)),
  M = WIDTH / 2,
  DEEP = 42, // how much of the half is drawn
  title = (t) => (t ? `<title>${esc(t)}</title>` : ''),
  svg = (box, cls, label, body) =>
    `<svg class="gk ${cls}" viewBox="${box}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${body}</svg>`;
/** From a press on a picture to metres, for each picture. */
export const PLACE = {
  goal: (x, y) => ({ gx: x, gz: -y }),
  half: (x, y) => ({ x: y, y: x - M }),
  pitch: (x, y) => ({ x, y: M - y }),
};
export const SPOT = {
  goal: (p) => [p.gx, -p.gz],
  half: (p) => [p.y + M, Math.min(DEEP - 0.6, p.x)],
  pitch: (p) => [p.x, M - p.y],
};
/** n: the shot's number in the list, so that a press on one picture can mark it on the other. */
const dot = ([x, y], r, s) =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${r}" class="${saved(s) ? 'kept' : 'in'}"${s.n === undefined ? '' : ` data-n="${Number(s.n)}"`}>${title(s.tip)}</circle>`;

const NET =
    Array.from({ length: 11 }, (_, i) => `M${f(-POST + ((i + 1) * POST * 2) / 12)} ${-BAR}V0`).join('') +
    [0.61, 1.22, 1.83].map((h) => `M${-POST} ${-h}H${POST}`).join(''),
  THIRDS = `M${f(-POST / 3)} ${-BAR}V0M${f(POST / 3)} ${-BAR}V0M${-POST} ${f(-BAR / 3)}H${POST}M${-POST} ${f((-BAR * 2) / 3)}H${POST}`;
/** The goal. shots: [{ gx, gz, end, tip }]. thirds: draw the nine parts. */
export const goalSheet = (shots, { label, thirds } = {}) =>
  svg(
    '-4.5 -3 9 3.6',
    'goalsheet',
    label,
    `<path class="net" d="${NET}"/>${thirds ? `<path class="thirds" d="${THIRDS}"/>` : ''}<path class="grass" d="M-4.5 0H4.5"/><path class="posts" d="M${-POST} 0V${-BAR}H${POST}V0"/><g class="dots">${[
      ...shots,
    ]
      .sort((a, b) => saved(b) - saved(a))
      .map((s) => dot(SPOT.goal(s), 0.14, s))
      .join('')}</g>`,
  );
/** The nine parts with a number in each. parts: from the top row down, each from the left. */
export const goalParts = (parts, label) =>
  `<table class="data goalparts" aria-label="${esc(label)}"><tbody>${[0, 1, 2]
    .map(
      (r) =>
        `<tr>${parts
          .slice(r * 3, r * 3 + 3)
          .map(
            (p) =>
              `<td title="${esc(p.name)}">${p.n ? `<b>${p.saves} of ${p.n}</b><small>usual ${(p.n - p.usual).toFixed(1)}</small>` : '<small>–</small>'}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('')}</tbody></table>`;

const HALF = `M0 ${DEEP}V0H68V${DEEP}M13.84 0V16.5H54.16V0M24.84 0V5.5H43.16V0M26.69 16.5A9.15 9.15 0 0 0 41.31 16.5`;
/** The half in front of the goal, the goal at the top. dots: [{ x, y, end, tip }]. */
export const halfSheet = (dots, { label } = {}) =>
  svg(
    `-1.5 -2 71 ${DEEP + 2.5}`,
    'halfsheet',
    label,
    `<path class="ink" d="${HALF}"/><circle cx="34" cy="11" r="0.35" class="pen"/><path class="mouth" d="M${M - POST} 0H${M + POST}"/><g class="dots">${[
      ...dots,
    ]
      .sort((a, b) => saved(b) - saved(a))
      .map((s) => dot(SPOT.half(s), 1.05, s))
      .join('')}</g>`,
  );
const PITCH =
  'M0 0H105V68H0zM52.5 0V68M0 13.84H16.5V54.16H0M0 24.84H5.5V43.16H0M105 13.84H88.5V54.16H105M105 24.84H99.5V43.16H105M16.5 26.69A9.15 9.15 0 0 1 16.5 41.31M88.5 26.69A9.15 9.15 0 0 0 88.5 41.31M43.35 34a9.15 9.15 0 1 0 18.3 0a9.15 9.15 0 1 0-18.3 0';
/** The whole pitch, the goalkeeper's goal on the left. kicks: [{ x, y, x2, y2, end, tip }]. */
export const kickSheet = (kicks, { label } = {}) =>
  svg(
    `-2 -2 ${LENGTH + 4} ${WIDTH + 4}`,
    'kicksheet',
    label,
    `<path class="ink" d="${PITCH}"/><path class="mouth" d="M0 ${M - POST}V${M + POST}"/><g class="flights">${kicks
      .map((k) => {
        const [a, b] = [SPOT.pitch(k), SPOT.pitch({ x: k.x2, y: k.y2 })];
        return `<g class="${k.end}">${title(k.tip)}<path d="M${a.map(f)}L${b.map(f)}"/><circle cx="${f(b[0])}" cy="${f(b[1])}" r="1.2"/></g>`;
      })
      .join('')}</g>`,
  );
