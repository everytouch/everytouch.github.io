// The list of clubs: one league at a time, or every league for a typed name.
import { $, LEAGUE_ORDER, fullName, param, plain, seasonOf, setParams, sorry, whereabouts } from './site.js';
import { clubCell, clubPanel, ordinal } from './views.js';
import { leagueName, leagueURL, years } from './clubs.js';
if (param('club')) location.replace(`/team/${location.search}${location.hash}`); // links from before teams had a page of their own
const list = $('list'),
  first = list.innerHTML,
  start = $('league').value;
let turn = 0;
/** The clubs of one league. The page arrives with the Premier League's. */
const one = (W, l) => {
  const [season, now] = W.latest[l],
    last = (c) =>
      Math.max(
        ...W.clubs
          .get(c)
          .filter((x) => x.league === l)
          .map((x) => x.to),
      ),
    older = [...W.clubs]
      .filter(([c, s]) => s.some((x) => x.league === l) && !now.includes(c))
      .map(([c]) => [c, seasonOf(l, last(c))])
      .sort((a, b) => b[1].localeCompare(a[1]) || a[0].localeCompare(b[0]));
  return clubPanel(l, season, now, older);
};
const found = (W, q) => {
  const by = Map.groupBy(
    [...W.clubs].filter(([c]) => plain(`${c} ${fullName(c)}`).includes(q)),
    ([, s]) => s[0].league,
  );
  return LEAGUE_ORDER.filter((l) => by.has(l))
    .map(
      (l) =>
        `<section class="panel"><header><h2>${leagueName(l)}</h2><a class="note link" href="${leagueURL(l)}">Tables and seasons</a></header><div class="clubs">${by
          .get(l)
          .map(([c, [x]]) =>
            clubCell(
              c,
              W.latest[l][1].includes(c)
                ? `${ordinal(W.latest[l][1].indexOf(c) + 1)} in ${years(W.latest[l][0])}`
                : `Last here in ${years(seasonOf(l, x.to))}`,
            ),
          )
          .join('')}</div></section>`,
    )
    .join('');
};
async function draw() {
  const q = plain($('find').value.trim()),
    l = $('league').value,
    mine = ++turn;
  setParams({ league: l === start ? '' : l });
  if (!q && l === start) {
    list.innerHTML = first;
    $('nothing').hidden = true;
    return;
  }
  const W = await whereabouts().catch(() => null);
  if (mine !== turn) return;
  if (!W) {
    sorry(list);
    return;
  }
  list.innerHTML = q ? found(W, q) : one(W, l);
  $('nothing').hidden = !!list.children.length;
}
$('find').oninput = draw;
$('league').onchange = () => {
  $('find').value = '';
  draw();
};
$('find').onkeydown = (e) => {
  if (e.key === 'Enter') list.querySelector('.clubs a')?.click();
};
if (LEAGUE_ORDER.includes(param('league'))) $('league').value = param('league');
if ($('league').value !== start || $('find').value) draw();
