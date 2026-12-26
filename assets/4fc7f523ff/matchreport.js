// The report of one match: a game from the open data, or one kept in this browser by "Your own match".
import { $, REPLAY_COMPS, getJSON, param, replayURL, sorry } from './site.js';
import { createTracker, unpackMatch } from './engine.js';
import { openDanger } from './danger.js';
import { openXG } from './xg.js';
import { brief, briefTable } from './brief.js';
import { save, toCSV } from './csv.js';
import { SOURCES } from './replay.js';
import { isMine, loadMine } from './locker.js';

const asked = param('game') ?? '',
  mine = isMine(asked),
  known = /^[wda]\w{3,12}$/.test(asked),
  [file, danger, models] = await Promise.all([
    mine
      ? loadMine(asked)
      : known
        ? getJSON(`data/replays/${asked}.json`).catch((e) => (/404/.test(e.message) ? undefined : null))
        : undefined,
    getJSON('data/danger.json').catch(() => null),
    getJSON('data/xg.json').catch(() => null),
  ]);
if (file === undefined) {
  $('report').hidden = true;
  $('none').hidden = false;
} else if (!file || !danger || !models) sorry($('brief'));
else {
  const data = unpackMatch(file),
    { match } = data,
    name = `${match.homeShort} ${match.homeScore}–${match.awayScore} ${match.awayShort}`;
  match.competition ??= REPLAY_COMPS[match.comp];
  let running;
  if (file.track) {
    const tr = createTracker(data);
    running = (id) => {
      const n = tr.totalsAt(id);
      return { distance: n.distance, sprints: n.sprints, top_speed: n.top_speed };
    };
  }
  const room = $('brief').clientWidth,
    made = brief(data, openDanger(danger), openXG(models, match.source), {
      running,
      wide: Math.max(300, room > 900 ? ((room - 20) * 6) / 11 - 28 : room - 28),
      watch: (t) => `${replayURL(asked)}&t=${Math.max(0, Math.round(t) - 8)}`,
      credit: SOURCES[match.source]?.credit ?? '',
      goalkeepers: mine,
    });
  $('brief').innerHTML = made.html;
  document.title = `${name}, match report: ${document.title.split(': ').at(-1)}`;
  const step = document.querySelector('#trail [aria-current]');
  if (step) step.textContent = name;
  if (mine) {
    const back = document.querySelector('#trail a[href="/analysis/matches/"]');
    if (back) Object.assign(back, { href: '/analysis/your-match/', textContent: 'Your own match' });
  }
  $('replay').href = replayURL(asked);
  $('clips').href = `/analysis/film/?game=${asked}`;
  $('print').onclick = () => print();
  $('save').onclick = () =>
    save(
      `${match.homeShort} ${match.homeScore}-${match.awayScore} ${match.awayShort} ${match.date ?? ''}.csv`,
      toCSV(briefTable(made)),
    );
}
