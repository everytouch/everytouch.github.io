// The Goalkeeper page: start a game, or go on with one that is kept in this browser.
import { $ } from './site.js';
import { day, esc } from './views.js';
import { all, drop, newId, put } from './locker.js';
import { fromTable, readGame, saved, toKeep } from './goalkeeper.js';
import { parseTable } from './matchfile.js';

const HOME = '/analysis/goalkeeper/',
  CANNOT = 'This browser would not keep the game. A private window often cannot. Try a normal window.',
  today = new Date();
$('date').value = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
  .map((n) => String(n).padStart(2, '0'))
  .join('-');

async function shelf() {
  const games = (await all('goalkeeper').catch(() => []))
    .map((r) => readGame(r.game))
    .sort((a, b) => b.date.localeCompare(a.date));
  $('shelf').hidden = !games.length;
  $('allGames').hidden = games.length < 2;
  if (games.length && !$('keeper').value) $('keeper').value = games[0].keeper;
  $('shelfList').innerHTML = games
    .map((g) => {
      const shots = g.moments.filter((m) => m.what === 'shot'),
        kept = shots.filter(saved).length,
        id = encodeURIComponent(g.id);
      return `<li data-id="${esc(g.id)}"><div><b>${g.keeper ? `${esc(g.keeper)} ` : ''}against ${esc(g.against)}</b><small>${[g.date && day(g.date), `${shots.length} on target, ${kept} saved`, `${g.moments.length} logged`].filter(Boolean).join(', ')}</small></div><p><a class="button" href="${HOME}report/?game=${id}">Report</a><a class="button" href="${HOME}log/?game=${id}">Add moments</a><button type="button" class="textlink" data-act="drop">Delete</button></p></li>`;
    })
    .join('');
}
await shelf();

$('shelfList').onclick = async (e) => {
  if (e.target.dataset.act !== 'drop') return;
  if (e.target.dataset.sure) {
    await drop('goalkeeper', e.target.closest('li').dataset.id);
    await shelf();
    return;
  }
  e.target.dataset.sure = '1';
  e.target.textContent = 'Delete for good?';
  setTimeout(() => {
    delete e.target.dataset.sure;
    e.target.textContent = 'Delete';
  }, 4000);
};
$('start').onsubmit = async (e) => {
  e.preventDefault();
  const game = readGame({
    id: newId(),
    keeper: $('keeper').value,
    against: $('against').value,
    date: $('date').value,
    half: $('half').value,
  });
  try {
    await put('goalkeeper', { id: game.id, game });
    location.href = `${HOME}log/?game=${game.id}`;
  } catch {
    $('startSaid').textContent = CANNOT;
  }
};
$('file').onchange = async () => {
  const [f] = $('file').files,
    say = (t) => {
      $('fileSaid').textContent = t;
    };
  if (!f) return;
  try {
    const games = f.size < 5e6 ? fromTable(parseTable(await f.text(), 2), newId) : null;
    if (!games?.length) return say('That is not a file saved from a goalkeeper report.');
    const kept = (await all('goalkeeper')).map((r) => readGame(r.game)),
      fresh = toKeep(games, kept, newId);
    for (const game of fresh) await put('goalkeeper', { id: game.id, game });
    say(
      fresh.length
        ? `Opened ${fresh.length} game${fresh.length === 1 ? '' : 's'}.${fresh.length < games.length ? ' The others were here already.' : ''}`
        : 'Everything in that file is here already.',
    );
    await shelf();
  } catch {
    say('That file could not be opened. It has to be one saved from a goalkeeper report.');
  } finally {
    $('file').value = '';
  }
};
