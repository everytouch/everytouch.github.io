// The words on a promotion race page, used when the page is made and again when a season or a club is picked.
import { fullName } from './clubs.js';
import { ordinal } from './views.js';
export const join = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
/** How many places go up, play off and go down, from the final table. */
export const zonesOf = (clubs) => {
  const up = clubs.filter((c) => c.zone === 'pr' && c.status !== 'PO').length,
    off = clubs.filter((c) => c.zone === 'pp' || c.status === 'PO').length,
    down = clubs.filter((c) => c.zone === 'r').length,
    n = clubs.length;
  return {
    up,
    off,
    down,
    n,
    bands: [
      ['pr', 1, up],
      ['pp', up + 1, up + off],
      ['r', n - down + 1, n],
    ],
  };
};
export const raceTitle = (clubs, po) =>
  `${join(clubs.slice(0, zonesOf(clubs).up).map((c) => c.team))} went straight up, and ${po.final.winner} followed`;
/** How one club's season went, in a sentence or two. */
export function raceStory(clubs, po, club) {
  const c = clubs.find((x) => x.team === club),
    place = clubs.indexOf(c) + 1,
    { up, off, down, n } = zonesOf(clubs),
    weeksIn = (a, b) => c.places.filter((p) => p >= a && p <= b).length,
    best = Math.min(...c.places),
    worst = Math.max(...c.places),
    count = (k, where) => (k ? [`${k} ${k === 1 ? 'week' : 'weeks'} ${where}`] : []);
  const how =
    c.status === 'PO'
      ? ', then won the play-offs'
      : place <= up
        ? ' and went straight up'
        : place <= up + off
          ? po.final.home === club || po.final.away === club
            ? ' and lost the play-off final'
            : ' and lost in the play-off semi-finals'
          : c.zone === 'r'
            ? ' and went down'
            : '';
  const spells = [
    ...count(weeksIn(1, up), up === 1 ? 'in first' : `in the top ${['', '', 'two', 'three'][up]}`),
    ...count(weeksIn(up + 1, up + off), 'in the play-off places'),
    ...count(weeksIn(n - down + 1, n), 'in the bottom ' + ['', 'place', 'two', 'three', 'four'][down]),
  ];
  return `${fullName(club)} finished ${ordinal(place)} with ${c.points} points${how}. ${best === worst ? `They were ${ordinal(best)} all season.` : `Their place went from ${ordinal(worst)} at worst to ${ordinal(best)} at best${spells.length ? `, with ${join(spells)}` : ''}.`}`;
}
