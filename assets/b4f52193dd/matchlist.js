// Every open game, with a link to its report.
import { $, REPLAY_COMPS, getJSON, param, setParams, sorry } from './site.js';
import { clubTag, day } from './views.js';

const games = await getJSON('data/replays.json').catch(() => null),
  STEP = 40;
let shown = STEP;
function teams() {
  const was = $('club').value,
    names = [
      ...new Set(games.filter((g) => !$('comp').value || g.comp === $('comp').value).flatMap((g) => [g.home, g.away])),
    ].sort((a, b) => a.localeCompare(b));
  $('club').replaceChildren(new Option('All teams', ''), ...names.map((t) => new Option(t, t)));
  $('club').value = names.includes(was) ? was : '';
}
function draw() {
  const [comp, club] = [$('comp').value, $('club').value],
    list = games.filter((g) => (!comp || g.comp === comp) && (!club || g.home === club || g.away === club));
  $('games').tBodies[0].innerHTML = list
    .slice(0, shown)
    .map(
      (g) =>
        `<tr><td>${day(g.date)}</td><th scope="row">${clubTag(g.home, 18)}</th><td><a class="link" href="/analysis/match/?game=${g.id}" aria-label="Report: ${g.home} ${g.score.join(' ')} ${g.away}">${g.score.join('–')}</a></td><th scope="row">${clubTag(g.away, 18)}</th><td>${REPLAY_COMPS[g.comp]}</td></tr>`,
    )
    .join('');
  $('count').textContent =
    `${list.length.toLocaleString('en-US')} ${list.length === 1 ? 'game' : 'games'}, newest first.`;
  $('more').hidden = shown >= list.length;
  setParams({ comp, club });
}
if (!games) sorry($('games').parentElement);
else {
  const n = Map.groupBy(games, (g) => g.comp);
  $('comp').append(
    new Option('All competitions', ''),
    ...Object.keys(REPLAY_COMPS)
      .filter((c) => n.has(c))
      .map((c) => new Option(`${REPLAY_COMPS[c]} (${n.get(c).length})`, c)),
  );
  if (n.has(param('comp'))) $('comp').value = param('comp');
  teams();
  if ([...$('club').options].some((o) => o.value === param('club'))) $('club').value = param('club') ?? '';
  $('comp').onchange = () => {
    shown = STEP;
    teams();
    draw();
  };
  $('club').onchange = () => {
    shown = STEP;
    draw();
  };
  $('more').onclick = () => {
    shown += 100;
    draw();
  };
  // The whole row opens the report, so nobody has to aim at the score.
  $('games').onclick = (e) => {
    if (!e.target.closest('a') && !getSelection().toString()) e.target.closest('tr')?.querySelector('a')?.click();
  };
  draw();
}
