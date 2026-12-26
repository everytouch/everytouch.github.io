// The player search's sums: percentiles inside a position, how well somebody fits a wish, who plays alike, and the shortlist kept in this browser.
import { QUALITIES } from './measure.js';

export const POSITIONS = [
  'Center back',
  'Full back',
  'Central midfielder',
  'Attacking midfielder',
  'Winger',
  'Center forward',
];
export const PLURAL = (p) =>
  p === 'Full back' || p === 'Center back' ? `${p}s` : p === 'Winger' ? 'Wingers' : `${p}s`;
/** What a club might ask for, as weights from 1 to 3. The first for each position is the one the page opens with. */
export const WISHES = {
  'Center forward': {
    'A goalscorer': { npxg: 3, box: 2, shots: 1 },
    'Strong in the air': { air: 3, npxg: 2, box: 1 },
    'A forward who creates': { xa: 3, danger: 2, dribbles: 1, npxg: 1 },
  },
  Winger: {
    'A dribbler': { dribbles: 3, danger: 2, box: 1 },
    'A creator': { xa: 3, intobox: 2, danger: 2, crossed: 1 },
    'A goal threat': { npxg: 3, box: 2, shots: 1 },
  },
  'Attacking midfielder': {
    'A creator': { xa: 3, intobox: 2, danger: 2 },
    'A goal threat': { npxg: 3, box: 2, xa: 1 },
  },
  'Central midfielder': {
    'A passer': { progress: 3, third: 2, safe: 1, longed: 1 },
    'A ball winner': { cuts: 3, duels: 3, stops: 1 },
    'Box to box': { box: 2, progress: 2, duels: 2, cuts: 1 },
  },
  'Full back': {
    'An attacking full back': { xa: 3, intobox: 2, crossed: 2, danger: 1 },
    'A defender first': { duels: 3, cuts: 3, stops: 1, air: 1 },
  },
  'Center back': {
    'A passer from the back': { progress: 3, third: 2, longed: 2, safe: 1 },
    'A stopper': { air: 3, duels: 2, cuts: 2, clears: 1 },
  },
};
export const WORDS = ['', 'a little', 'a lot', 'most'];
/** One row of "how much each thing matters". The build writes the first ones, so the page does not move when the rest arrives. */
export const wishRow = (k, w) => {
  const { label } = quality(k);
  return `<li><label><span>${label}</span><input type="range" min="1" max="3" value="${w}" data-key="${k}" aria-label="${label}: how much it matters" aria-valuetext="${WORDS[w]}"></label><i>${WORDS[w]}</i><button type="button" data-drop="${k}" aria-label="Leave out ${label.toLowerCase()}">×</button></li>`;
};
/** Under this, half a season says little about the other half, so the number is shown but called what it is. */
export const SHAKY = 0.4;
export const SEASON_END = '2018-06-30';
export const ageOf = (born) => {
  if (!born) return null;
  const [y, m, d] = born.split('-').map(Number),
    [Y, M, D] = SEASON_END.split('-').map(Number);
  return Y - y - (M < m || (M === m && D < d) ? 1 : 0);
};

/** Opens web/data/scout/players.json. */
export function openPeople({ qualities, steady, players }) {
  const at = Object.fromEntries(qualities.map((k, i) => [k, i])),
    byId = new Map(players.map((p) => [p.i, p])),
    ladders = new Map(
      POSITIONS.map((pos) => {
        const own = players.filter((p) => p.p === pos);
        return [pos, qualities.map((_, i) => own.map((p) => p.v[i]).sort((a, b) => a - b))];
      }),
    );
  /** The share of players in the same position who have less, from 0 to 100. Ties count half. */
  const percentile = (p, key) => {
    const list = ladders.get(p.p)[at[key]],
      v = p.v[at[key]];
    let low = 0,
      equal = 0;
    for (const x of list)
      if (x < v) low++;
      else if (x === v) equal++;
      else break;
    return list.length > 1 ? Math.min(100, Math.max(0, ((low + (equal - 1) / 2) / (list.length - 1)) * 100)) : 50;
  };
  const marks = new Map(); // every player's percentiles, worked out once
  const allOf = (p) =>
    marks.get(p.i) ??
    marks
      .set(
        p.i,
        qualities.map((k) => percentile(p, k)),
      )
      .get(p.i);
  return {
    players,
    steady,
    byId,
    value: (p, key) => p.v[at[key]],
    percentile: (p, key) => allOf(p)[at[key]],
    /** How well somebody fits: the average of their percentiles, weighted by what was asked for. */
    fit(p, wish) {
      let sum = 0,
        all = 0;
      for (const [k, w] of Object.entries(wish)) {
        sum += w * allOf(p)[at[k]];
        all += w;
      }
      return all ? sum / all : 0;
    },
    size: (pos) => ladders.get(pos)[0].length,
    /** The players in the same position with the most similar profile. Numbers that are mostly luck are left out. */
    alike(p, count = 6) {
      const use = qualities.map((k, i) => [k, i]).filter(([k]) => steady[k] >= SHAKY),
        mine = allOf(p);
      return players
        .filter((q) => q.p === p.p && q !== p)
        .map((q) => {
          const o = allOf(q);
          return { p: q, off: Math.sqrt(use.reduce((n, [, i]) => n + (mine[i] - o[i]) ** 2, 0) / use.length) };
        })
        .sort((a, b) => a.off - b.off)
        .slice(0, count)
        .map((x) => ({ p: x.p, same: Math.max(0, 100 - x.off * 1.6) }));
    },
  };
}
export const quality = (key) => QUALITIES.find((q) => q.key === key);
/** A value the way it is written: 0.45, 78%, +0.12. */
export const written = (q, v) =>
  q.share ? `${v.toFixed(0)}%` : `${q.sign && v > 0 ? '+' : ''}${v.toFixed(q.d)}`.replace('-', '−');

// ---------- The shortlist and the notes, kept only in this browser ----------
const load = (key, fine, empty) => {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return fine(v) ? v : empty;
  } catch {
    return empty;
  }
};
const keep = (key, v) => {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export const shortlist = () =>
  load('shortlist', Array.isArray, [])
    .filter((x) => Number.isInteger(x))
    .slice(0, 100);
export function toggleShort(id) {
  const now = shortlist(),
    on = !now.includes(id);
  keep('shortlist', on ? [...now, id].slice(-100) : now.filter((x) => x !== id));
  return on;
}
const notes = () => load('scoutnotes', (v) => v && typeof v === 'object' && !Array.isArray(v), {});
export const noteOn = (id) => {
  const all = notes();
  return Object.hasOwn(all, id) ? String(all[id]).slice(0, 4000) : '';
};
export function setNote(id, text) {
  const all = notes();
  if (text.trim()) all[id] = text.slice(0, 4000);
  else delete all[id];
  return keep('scoutnotes', all);
}

const bare = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** The name people know: "L. Messi" and "Lionel Andrés Messi Cuccittini" make Lionel Messi. */
export function knownAs(short, full) {
  const [, initial, rest] = short.match(/^(\p{Lu}\p{Ll}?)\. ?(.+)$/u) ?? [];
  if (!initial || !full) return short;
  const first = full.split(' ').find((w) => bare(w).startsWith(bare(initial)) && w.length > 2);
  return first ? `${first} ${rest}` : short;
}
