// A league table as it stood after any matchweek.
import { resultOf } from './views.js';
/**
 * Places come from the season file, the same ones the title race draws. A postponed match counts in the week it was first planned for.
 * After the last week this is the official table, with any points the league took away.
 */
export function tableAt({ clubs, matches, weeks }, week) {
  const last = clubs[0].places.length;
  if (!weeks || week >= last) return clubs;
  const list = matches.filter((m) => m.week <= week).sort((a, b) => a.week - b.week);
  return clubs
    .map((c) => {
      const row = {
        team: c.team,
        points: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        scored: 0,
        conceded: 0,
        form: '',
        zone: '',
        place: c.places[week - 1],
      };
      for (const m of list) {
        if (m.homeShort !== c.team && m.awayShort !== c.team) continue;
        const { f, a, letter } = resultOf(m, c.team);
        row.scored += f;
        row.conceded += a;
        row[{ W: 'won', D: 'drawn', L: 'lost' }[letter]]++;
        row.points += { W: 3, D: 1, L: 0 }[letter];
        row.form = (row.form + letter).slice(-5);
      }
      return row;
    })
    .sort((a, b) => a.place - b.place);
}
