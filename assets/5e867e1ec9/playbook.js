// A match in the playbook: what worked for each team, and its shots as plays that can be run.
import { $, getJSON, param, setParams, sorry } from './site.js';
import { callDetail, callList, firstCall, playList } from './calls.js';
import { diagram, nameOf, place, secondsOf, shooter, whereAt, wordsOf } from './chalk.js';
const root = $('book'),
  id = document.documentElement.dataset.id;
const [d, moves, all] = await Promise.all([
  getJSON(`data/playbook/${id}.json`),
  root.dataset.moves ? getJSON(`data/moves/${id}.json`) : null,
  getJSON('data/calls.json'),
]).catch(() => {
  sorry(root);
  throw new Error('no data');
});
const teams = d.teams.map((t) => ({ ...t, rows: t.rows.map((r) => ({ ...r, ...all[r.key] })) })),
  size = { length: d.length, width: d.width },
  state = {
    team: param('team') === '2' ? 1 : 0,
    call: param('call'),
    play: Math.max(0, (Number(param('play')) || 1) - 1),
  };
const near = matchMedia('(max-width: 760px)');

// ---------- What worked ----------
function drawCall(move) {
  const t = teams[state.team],
    r = t.rows.find((x) => x.key === state.call && x.n) ?? t.rows.find((x) => x.key === firstCall(t.rows));
  state.call = r.key;
  $('calls').innerHTML = callList(t.rows, r.key);
  $('call').innerHTML = callDetail(size, r, t.name, r.recipeAll, moves ? moves[state.team][r.key] : r.lines);
  keep();
  if (move && near.matches) $('call').scrollIntoView({ block: 'start' });
}
$('calls').onclick = (e) => {
  const b = e.target.closest('[data-call]');
  if (b) {
    state.call = b.dataset.call;
    drawCall(true);
    $('calls').querySelector('[aria-current]')?.focus({ preventScroll: true });
  }
};
const keep = () =>
  setParams({
    team: state.team ? 2 : '',
    call: state.call === firstCall(teams[state.team].rows) ? '' : state.call,
    play: state.play ? state.play + 1 : '',
  });

// ---------- Shots as plays ----------
let running = 0;
function stop() {
  cancelAnimationFrame(running);
  running = 0;
  if ($('run')) $('run').textContent = 'Run the play';
}
function drawPlay(move) {
  if (!$('playRows')) return;
  stop();
  const { plays } = teams[state.team];
  if (!plays.length) {
    $('playRows').innerHTML = '';
    $('playBox').innerHTML = '<p class="note">No shot in this match came after a pass.</p>';
    return;
  }
  state.play = Math.min(state.play, plays.length - 1);
  const p = plays[state.play],
    lines = wordsOf(p);
  $('playRows').innerHTML = playList(plays, state.play);
  $('playBox').innerHTML =
    `<figure>${diagram(size, p)}<figcaption>O has the ball, X defends. Solid is a pass, wavy is a carry, dashed is a run, yellow is the shot.</figcaption></figure><div class="calltext"><h2>${nameOf(p)}</h2><p class="note">Minute ${p.minute}, ${p.start.toLowerCase()}. ${shooter(p)}${p.goal ? ' scored' : ' took the shot'}.</p><p><button type="button" class="main" id="run">Run the play</button></p><ol class="walk">${lines.map((l) => `<li data-at="${l.at.join(' ')}"${l.spare ? ' class="extra"' : ''}>${l.text}</li>`).join('')}</ol></div>`;
  $('run').onclick = () => (running ? (stop(), rest(p)) : start(p));
  keep();
  if (move && near.matches) $('playBox').scrollIntoView({ block: 'start' });
}
const svg = () => $('playBox').querySelector('svg'),
  put = (node, at) => {
    if (node && at) {
      const [x, y] = place(size, at);
      node.dataset.ball === undefined
        ? node.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`)
        : (node.setAttribute('cx', x.toFixed(2)), node.setAttribute('cy', y.toFixed(2)));
    }
  };
function show(p, t) {
  for (const q of p.players) put(svg().querySelector(`[data-man="${q.id}"]`), whereAt(q.path, p.fps, t));
  put(svg().querySelector('[data-ball]'), whereAt(p.ball, p.fps, t));
  const now = new Set(
    p.steps.flatMap((s, i) => (t >= s.t && (t <= s.end || i === p.steps.length - 1) ? [String(i)] : [])),
  );
  for (const li of $('playBox').querySelectorAll('.walk li'))
    li.classList.toggle(
      'here',
      li.dataset.at.split(' ').some((k) => now.has(k)),
    );
}
function rest(p) {
  svg().classList.remove('going');
  show(p, 0);
  for (const li of $('playBox').querySelectorAll('.walk .here')) li.classList.remove('here');
}
function start(p) {
  const long = secondsOf(p);
  let from;
  $('run').textContent = 'Stop';
  svg().classList.add('going');
  const tick = (ms) => {
    from ??= ms;
    const t = (ms - from) / 1000;
    show(p, Math.min(t, long));
    if (t < long + 1.2) running = requestAnimationFrame(tick);
    else {
      stop();
      rest(p);
    }
  };
  running = requestAnimationFrame(tick);
}
if ($('playRows'))
  $('playRows').onclick = (e) => {
    const b = e.target.closest('[data-play]');
    if (b) {
      state.play = Number(b.dataset.play);
      drawPlay(true);
      $('playRows').querySelector('[aria-current]')?.focus({ preventScroll: true });
    }
  };

for (const input of document.querySelectorAll('input[name=side]')) {
  input.checked = Number(input.value) === state.team;
  input.onchange = () => {
    state.team = Number(input.value);
    state.call = null;
    state.play = 0;
    drawCall();
    drawPlay();
  };
}
drawCall();
drawPlay();
