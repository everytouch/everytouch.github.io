// Every game that has film and a live map, in one list. The one on top plays on this page.
import { $, param, setParams } from './site.js';
import { openFilm } from './filmmap.js';
openFilm(document.documentElement.dataset);
const club = $('filmClub'),
  rows = [...$('filmList').children];
/** Only one club's games, or all of them. */
function show() {
  let n = 0;
  for (const r of rows) {
    r.hidden = Boolean(club.value) && !r.dataset.clubs.split(' ').includes(club.value);
    if (!r.hidden) n++;
  }
  $('filmCount').textContent = `${n} game${n === 1 ? '' : 's'}`;
}
if (club) {
  const asked = param('club');
  if ([...club.options].some((o) => o.value === asked)) club.value = asked;
  club.onchange = () => {
    show();
    setParams({ club: club.value });
  };
  show();
}
