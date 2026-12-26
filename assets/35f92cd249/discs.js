// One circle per player, used on every moving map: the team's color with the shirt number inside.
// A name shows only for the player on the ball, the one picked and the one pointed at.
import { look, onDark, textOn } from './clubs.js';
import { el } from './pitch.js';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  far = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
/** Two shirt colors that are easy to tell apart. When the clubs look alike, the visitors get their second color, or a plain one. */
export function kits(home, away) {
  const a = look(home)[1],
    [, b, second] = look(away);
  return [a, far(a, b) >= 130 ? b : far(a, second) >= 130 ? second : far(a, '#ffffff') > 200 ? '#ffffff' : '#13211b'];
}
/** The same colors for charts on the dark panels: lightened where they would be lost, and kept apart. */
export const readable = (colors) => {
  const [a, b] = colors.map(onDark);
  return [a, far(a, b) > 110 ? b : ['#dfe6ec', '#8ea2b5', '#f0a35e'].find((c) => far(a, c) > 150)];
};
/** For a printed report, on white. A color too pale for that is swapped for the one in `plan`. */
export const onPaper = (colors, plan) => {
  const [a, b] = colors.map((c, i) => (far(c, '#ffffff') > 150 && far(c, colors[1 - i]) > 90 ? c : plan[i]));
  return [a, far(a, b) > 110 ? b : ['#1d4e89', '#13211b', '#c0561a'].find((c) => far(a, c) > 150)];
};
/** Puts the two colors on a map. Everything inside it that belongs to a side picks them up. */
export function dress(node, colors) {
  ['home', 'away'].forEach((side, i) => {
    node.style.setProperty(`--${side}`, colors[i]);
    node.style.setProperty(`--${side}-ink`, textOn(colors[i]));
  });
  return colors;
}

const SMALL = new Set(['de', 'da', 'do', 'dos', 'di', 'del', 'van', 'von', 'der', 'den', 'el', 'al', 'la', 'le']);
/** Two letters for a player whose number is not in the data: "A. Griezmann" is AG, "Fernandinho" is Fe. */
export function initials(name) {
  const parts = name
    .replace(/[.’'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !SMALL.has(w.toLowerCase()));
  return parts.length > 1
    ? `${parts[0][0]}${parts.at(-1)[0]}`.toUpperCase()
    : `${(parts[0] ?? '?')[0].toUpperCase()}${(parts[0] ?? '')[1] ?? ''}`;
}

/** Someone a step off the pitch, to take a throw-in for example, is drawn with the whole circle on the grass. */
const inView = ([x, y], r) =>
  x < -4 || x > 124 || y < -4 || y > 84
    ? [x, y]
    : [Math.min(124 - r, Math.max(r - 4, x)), Math.min(84 - r, Math.max(r - 4, y))];
/** The number in a circle never gets smaller than this on screen, in pixels. On a phone the circles grow to fit it. */
const LEAST = 9;
/** list: { id, side, number, name, shortName, position, goalkeeper, blank }. blank: leave the circle empty when there is no number. r: the circle's size in yards. onPick(id): makes everyone but goalkeepers clickable. */
export function createPeople({ svg }, list, { r = 2.1, onPick } = {}) {
  const layer = el('g', { class: 'people' }, svg),
    set = (n, attrs) => {
      for (const k in attrs) n.setAttribute(k, attrs[k]);
    };
  const men = new Map(
    list.map((p) => {
      const g = el('g', {}, layer),
        halo = el('circle', { class: 'halo' }, g),
        body = el('circle', { class: 'body' }, g),
        num = el('text', { class: `num${p.number ? '' : ' letters'}` }, g),
        tag = el('text', { class: 'tag' }, g),
        title = el('title', {}, g),
        pick = onPick && !p.goalkeeper,
        hit = pick ? el('circle', { class: 'hit' }, g) : null;
      num.textContent = p.number || (p.blank ? '' : initials(p.name));
      tag.textContent = p.shortName;
      if (pick) g.addEventListener('click', () => onPick(p.id));
      return [
        p.id,
        {
          p,
          g,
          halo,
          body,
          num,
          tag,
          title,
          hit,
          base: `man ${p.side}${pick ? ' pick' : ''}`,
          cls: '',
          spot: '',
          at: null,
        },
      ];
    }),
  );
  let base = r; /* the size asked for, before a small screen makes it bigger */
  function size(next = base) {
    base = next;
    const wide = svg.clientWidth;
    r = wide ? Math.max(base, Math.min(base * 1.45, (LEAST * 128) / (1.16 * wide))) : base;
    for (const m of men.values()) {
      set(m.body, { r });
      set(m.halo, { r: r * 1.36 });
      if (m.hit) set(m.hit, { r: r * 1.75 });
      m.num.style.fontSize = `${r * 1.16}px`;
      m.num.style.strokeWidth = `${r * 0.1}px`;
      m.tag.style.fontSize = `${r * 1.24}px`;
      m.spot = '';
    }
  }
  size(r);
  let seen = svg.clientWidth;
  new ResizeObserver(() => {
    if (svg.clientWidth !== seen) {
      seen = svg.clientWidth;
      size();
    }
  }).observe(svg);
  return {
    node: layer,
    size,
    /** now: [{ playerId, x, y, estimated }]. on: who has the ball, and who it is going to. ease: 1 moves at once, less glides. Says whether anyone is still gliding. */
    draw(now, { on = [], chosen = null, fade = false, ease = 1, turned = false } = {}) {
      const here = new Map(now.map((n) => [n.playerId, n]));
      let left = 0;
      for (const [id, m] of men) {
        const n = here.get(id);
        m.g.style.display = n ? '' : 'none';
        if (!n) {
          m.at = null;
          continue;
        }
        if (!m.at || ease >= 1) m.at = [n.x, n.y];
        else
          [n.x, n.y].forEach((v, i) => {
            m.at[i] += (v - m.at[i]) * ease;
            left = Math.max(left, Math.abs(v - m.at[i]));
          });
        const [x, y] = inView(m.at, r);
        m.g.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
        const has = id === on[0],
          cls = `${m.base}${n.estimated ? ' guess' : ''}${id === chosen ? ' chosen' : ''}${has ? ' onball' : ''}${fade && id !== chosen && !on.includes(id) ? ' dim' : ''}`;
        if (cls !== m.cls) {
          const up = (id === chosen || has) && !(m.cls.includes(' chosen') || m.cls.includes(' onball'));
          m.g.setAttribute('class', cls);
          m.cls = cls;
          m.title.textContent = `${m.p.name}, ${m.p.goalkeeper ? 'goalkeeper' : (m.p.position ?? 'player').toLowerCase()}${n.estimated ? ' (estimated position)' : ''}`;
          if (up) layer.append(m.g);
        }
        // The name goes above the circle, or below it for the picked player and near the top edge. At the sides it leans inward. A turned map has everything the other way up.
        const across = turned ? 120 - x : x,
          down = turned ? 80 - y : y,
          below = down < r * 2.6 || (id === chosen && !has && down < 80 - r * 2.6),
          spot = `${below}|${across < 12 ? 'start' : across > 108 ? 'end' : 'middle'}`;
        if (spot !== m.spot) {
          m.spot = spot;
          const [, anchor] = spot.split('|');
          set(m.tag, { y: (below ? 1 : -1) * r * 2.25, x: anchor === 'start' ? -r : anchor === 'end' ? r : 0 });
          m.tag.style.textAnchor = anchor;
        }
      }
      return left > 0.03;
    },
    /** The text that names a player, for maps that say more than the name. */
    label: (id) => men.get(id).tag,
    /** Where a player's circle is drawn now, for the ball to sit beside it. */
    circle(id) {
      const m = men.get(id);
      return m?.at ? { x: m.at[0], y: m.at[1], r, dir: m.p.side === 'home' ? 1 : -1 } : null;
    },
  };
}
