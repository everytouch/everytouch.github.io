import { $, h, club, color, lineColor, matchColors, textOn, getJSON, show, param, playerURL, setParams, shirt, statOptions, copyLink, sorry } from './site.js';
import { createTracker, unpackMatch } from './engine.js';
import { createPitch, el } from './pitch.js';
import { createBall } from './ball.js';
import { createCornerMap } from './cornermap.js';
import { createRace } from './race.js';
import { createShots } from './shots.js';
import { createMoments, LEAD } from './moments.js';
import { createNow } from './now.js';
import { matchLines } from './words.js';
import { heading, report } from './replay.js';

// A match with a page of its own names itself. The page for open replays (/replay/?game=…) reads the address.
const own = document.documentElement.dataset.id, wanted = /^[wda]\w{3,12}$/.test(param('game') ?? '') ? param('game') : null, gone = () => { $('found').hidden = true; $('none').hidden = false; };
const file = own || wanted ? await getJSON(own ? `data/matches/${own}.json` : `data/replays/${wanted}.json`).catch((e) => (/404/.test(e.message) ? 404 : null)) : 404;
if (file === 404) gone(); else if (file) { if (file.match.open) heading(file); await start(unpackMatch(file)); } else sorry($('stage'));

async function start(data) {
  const tr = createTracker(data), { match } = data, clubs = { home: match.homeShort, away: match.awayShort }, SIDES = ['home', 'away'];
  const open = Boolean(match.open), videos = open ? {} : await getJSON('data/videos.json').catch(() => ({})); await document.fonts.load('600 10px Archivo').catch(() => {});
  const statOf = (key) => tr.stats.find((s) => s.key === key), asked = Number(param('player'));
  const when = Number(param('t')), state = { t: param('t') && when >= 0 ? Math.min(when, tr.duration) : tr.duration, playing: false, view: 'pitch', playerId: tr.outfield.some((p) => p.id === asked) ? asked : (open && data.goals.find((g) => !g.ownGoal && tr.outfield.some((p) => p.id === g.playerId))?.playerId) || tr.leaderboard('touches')[0].player.id, stat: statOf(param('stat')) ? param('stat') : tr.tracked ? 'distance' : 'touches', recent: param('heat') === '10' }, RECENT = 600; // the last 10 minutes

  // ---------- Header ----------
  const score = $('score'), clock = $('clock'), scorers = { home: $('homeScorers'), away: $('awayScorers') };
  const minute = (t) => { const [m, extra] = tr.clockAt(t).split('+'); return extra ? `${m}+${parseInt(extra, 10) + 1}'` : `${parseInt(m, 10) + 1}'`; };
  const scorer = (g) => `${g.playerId ? tr.player(g.playerId).shortName : 'Own goal'}${g.ownGoal && g.playerId ? ' (own goal)' : ''}`;

  // ---------- Pitch, boxes and arrows ----------
  const pitch = createPitch($('stage'), 'Pitch with a labeled box for every player'), { svg } = pitch;
  svg.prepend(el('defs')); svg.firstChild.innerHTML = SIDES.map((s) => `<marker id="head-${s}" class="${s}" viewBox="-1 -1 8 8" refX="5" refY="3" markerWidth="2.2" markerHeight="2.2" markerUnits="userSpaceOnUse" orient="auto"><path class="head" d="M0 0L6 3L0 6z"/></marker>`).join('');
  for (const [x, anchor, text] of [[0, 'start', `${clubs.home} →`], [120, 'end', `← ${clubs.away}`]]) el('text', { x, y: -1.2, class: 'dir', 'text-anchor': anchor }, svg).textContent = text;
  const moves = el('g', {}, svg), pointers = el('g', {}, svg), boxes = el('g', {}, svg), ball = createBall(pitch, tr, 1.5); // back to front, with the ball on top
  let H = 2.9, scale = 1;
  const tags = new Map(data.players.map((p) => {
    const under = el('g', { class: `p ${p.side}` }, pointers), lead = el('line', { class: 'lead', 'marker-end': `url(#head-${p.side})` }, under), dot = el('circle', { r: 0.8, class: 'dot' }, under);
    const g = el('g', { class: `p ${p.side}` }, boxes), rect = el('rect', { rx: 0.4, class: 'plate' }, g), chip = el('rect', { rx: 0.4, class: 'chip' }, g), num = el('text', {}, g), text = el('text', {}, g), title = el('title', {}, g);
    num.textContent = p.number ?? ''; text.textContent = p.shortName; chip.style.fill = color(clubs[p.side]); num.style.fill = textOn(color(clubs[p.side]));
    g.addEventListener('click', () => { if (!p.goalkeeper) pickPlayer(p.id); });
    return [p.id, { p, g, under, lead, dot, rect, chip, num, text, title, w: 0, cw: 0, slot: 0, at: null }];
  }));
  /** Labels grow on small screens so names stay readable. */
  function sizeTags() {
    const width = pitch.box.clientWidth; if (!width) return; scale = Math.min(1.45, Math.max(1, 860 / width)); H = 2.9 * scale; svg.style.setProperty('--label', `${1.85 * scale}px`); ball.size(1.5 * scale);
    for (const tag of tags.values()) { const hidden = tag.g.style.display; tag.g.style.display = ''; tag.cw = tag.num.getComputedTextLength() + (tag.p.number ? 1.1 : 0.9) * scale; tag.w = tag.cw + tag.text.getComputedTextLength() + 1.3 * scale; tag.g.style.display = hidden; set(tag.chip, { width: tag.cw, height: H }); set(tag.rect, { width: tag.w, height: H }); tag.at = null; }
    drawnAt = -1;
  }
  // Try spots around the player until the box is clear of the others. Prefer the spot used last time.
  const SLOTS = [[0, -4], [0, 4], [-6, -4], [6, -4], [-6, 4], [6, 4], [0, -7.5], [0, 7.5], [-9, 0], [9, 0], [-9, -7.5], [9, -7.5], [-9, 7.5], [9, 7.5], [0, -11], [0, 11], [-9, -11], [9, -11], [-9, 11], [9, 11], ...[-14, 14, -20, 20, -27, 27].flatMap((dx) => [0, -4, 4, -8, 8, -12, 12].map((dy) => [dx, dy])), [0, -15], [0, 15], [-9, -15], [9, -15], [-9, 15], [9, 15], ...[-35, 35].flatMap((dx) => [0, -5, 5, -10, 10, -15, 15].map((dy) => [dx, dy]))];
  const fading = () => $('showFade').checked && state.t < tr.duration;
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y, b.y) + H - Math.max(a.y, b.y));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; function set(n, attrs) { for (const k in attrs) n.setAttribute(k, attrs[k]); }
  function drawBoxes(t, ease) {
    const over = t >= tr.duration, now = over ? tr.usualPositions() : tr.positionsAt(t), on = tr.onBall(t), here = new Set(now.map((n) => n.playerId)), placed = []; let far = 0;
    for (const [pid, tag] of tags) { tag.g.style.display = tag.under.style.display = here.has(pid) ? '' : 'none'; if (!here.has(pid)) tag.at = null; }
    now.sort((a, b) => (b.playerId === state.playerId) - (a.playerId === state.playerId) || a.playerId - b.playerId);
    for (const n of now) {
      const tag = tags.get(n.playerId); let best = null;
      SLOTS.forEach(([dx, dy], i) => {
        const r = { x: Math.min(123.6 - tag.w, Math.max(-3.6, n.x + dx * scale - tag.w / 2)), y: Math.min(83.6 - H, Math.max(-3.6, n.y + dy * scale - H / 2)), w: tag.w };
        const hits = placed.reduce((s, q) => s + overlap(r, q), 0), dots = now.filter((m) => m.x > r.x - 0.5 && m.x < r.x + r.w + 0.5 && m.y > r.y - 0.5 && m.y < r.y + H + 0.5).length;
        const cost = (hits > 0 ? 20 : 0) + hits * 10 + dots * 3 + Math.hypot(dx, dy) * 0.25 - (i === tag.slot ? 2 : 0); if (!best || cost < best.cost) best = { cost, r, i };
      });
      tag.slot = best.i; placed.push(best.r);
      const goal = { x: n.x, y: n.y, bx: best.r.x - n.x, by: best.r.y - n.y }; if (!tag.at || calm) tag.at = goal; else for (const k in goal) { tag.at[k] += (goal[k] - tag.at[k]) * ease; far = Math.max(far, Math.abs(goal[k] - tag.at[k])); }
      const { x, y } = tag.at, bx = x + tag.at.bx, by = y + tag.at.by, sx = Math.min(bx + tag.w, Math.max(bx, x)), sy = Math.min(by + H, Math.max(by, y)), d = Math.hypot(x - sx, y - sy) || 1;
      set(tag.dot, { cx: x, cy: y }); set(tag.rect, { x: bx, y: by }); set(tag.chip, { x: bx, y: by }); set(tag.num, { x: bx + tag.cw / 2, y: by + H / 2 }); set(tag.text, { x: bx + (tag.cw + tag.w) / 2, y: by + H / 2 });
      set(tag.lead, { x1: sx, y1: sy, x2: x - ((x - sx) / d) * 0.8, y2: y - ((y - sy) / d) * 0.8 });
      const cls = `p ${tag.p.side}${n.estimated ? ' estimated' : ''}${n.playerId === state.playerId ? ' chosen' : fading() && !on.includes(n.playerId) ? ' dim' : ''}`;
      if (tag.g.getAttribute('class') !== cls) { set(tag.g, { class: cls }); set(tag.under, { class: cls }); tag.title.textContent = `${tag.p.name}, ${tag.p.position}${n.estimated ? ' (estimated position)' : ''}`; }
    }
    return far > 0.03; // still gliding into place
  }
  const pace = () => (state.view === 'video' && video.loaded ? 1 : Number($('speed').value));
  function drawMoves(t) {
    const speed = pace(); ball.draw(t, speed); moves.replaceChildren(); if (t >= tr.duration) return;
    // An arrow shows where the ball is going now; the trail behind the ball shows where it has been. Above 5x there is no time to read arrows, so only shots keep theirs.
    for (const m of tr.recentMoves(t, Math.max(4, speed * 0.8))) { if (m.type === 'Shot' ? m.age > Math.max(2, speed * 0.8) : speed > 5 || m.age > (m.duration ?? 1)) continue; const { side } = tr.player(m.playerId), g = el('g', { class: `move ${side} ${m.type}`, }, moves), at = { x1: m.x, y1: m.y, x2: m.x2, y2: m.y2 }; el('line', { ...at, class: 'halo' }, g); el('line', { ...at, 'marker-end': `url(#head-${side})` }, g); }
  }

  // ---------- Side panel ----------
  const has = (key) => ['possession', 'accuracy', 'passes'].includes(key) || Boolean(statOf(key)), named = (key, usual) => (open && statOf(key)?.label) || usual;
  const cellButton = (row, content, onclick) => row.insertCell().append(h('button', { onclick }, ...content));
  const running = ['distance', 'sprints', 'top_speed'], listed = [...tr.stats.filter((s) => running.includes(s.key)), ...tr.stats.filter((s) => !running.includes(s.key))]; // running numbers first, where there are any
  const totalRows = new Map(listed.map((s) => { const row = $('totals').tBodies[0].insertRow(); row.title = s.help; cellButton(row, [s.label], () => pickStat(s.key)); return [s.key, { row, now: row.insertCell(), full: row.insertCell() }]; }));
  const boardRows = new Map(tr.outfield.map((p) => { const row = $('board').tBodies[0].insertRow(); cellButton(row, [shirt(clubs[p.side]), p.shortName], () => pickPlayer(p.id)); return [p.id, { row, now: row.insertCell() }]; }));
  const bars = matchColors(clubs.home, clubs.away, lineColor), compare = [['Distance run', 'distance', 1, ' km'], ['Sprints', 'sprints', 0, ''], ['Top speed', 'top_speed', 1, ' km/h'], ['Possession', 'possession', 0, '%'], ['Expected goals', 'xg', 2, ''], ['Shots', 'shots', 0, ''], ['Shots on target', 'shots_on_target', 0, ''], ['Passes', 'passes', 0, ''], ['Pass accuracy', 'accuracy', 0, '%'], ['Chances created', 'chances_created', 0, ''], ['Corners', 'corners', 0, ''], ['Tackles', 'tackles', 0, ''], ['Interceptions', 'interceptions', 0, ''], ['Fouls', 'fouls', 0, '']].filter(([, key]) => has(key)).map(([label, key, digits, unit]) => {
    const [a, b] = [h('b', {}), h('b', {})], [x, y] = bars.map((c) => { const i = h('i', {}); i.style.background = c; return i; }); $('teamsTab').append(h('div', { className: 'versus' }, a, h('span', {}, key === 'tackles' ? named(key, label) : label), b, h('div', {}, x, y))); return { key, digits, unit, a, b, x, y };
  });
  $('teamsTab').prepend(h('div', { className: 'versus names' }, club(clubs.home), club(clubs.away))); $('teamsTab').append(h('p', { className: 'note' }, `Possession is each team’s share of passes. Defending numbers leave out goalkeepers.${tr.tracked ? ' A sprint is faster than 25 km/h.' : ''}`));
  let tabPicked = false; // the Video view opens on the moments, unless the visitor chose another tab
  for (const r of document.querySelectorAll('[name=tab]')) r.onchange = () => { tabPicked = true; for (const t of ['momentsTab', 'playerTab', 'everyoneTab', 'teamsTab']) $(t).hidden = t !== r.value; };

  // What the heatmap shows: the match so far, or the last 10 minutes, each on a fixed scale.
  const heatPoints = (t) => tr.statPoints(state.playerId, state.stat, t, state.recent ? t - RECENT : -1);
  let order = '', fullMax = 0, drawnAt = -1, textAt = 0, last = performance.now(), wide = 0, moving = true;
  function drawText(t) {
    const p = tr.player(state.playerId), stat = statOf(state.stat), now = tr.totalsAt(p.id, t), full = tr.totalsAt(p.id), s = tr.scoreAt(t);
    score.textContent = `${s.home} – ${s.away}`; clock.textContent = t >= tr.duration ? 'Full time' : tr.clockAt(t);
    for (const side of SIDES) { const text = data.goals.filter((g) => g.side === side && g.t <= t).map((g) => `${scorer(g)} ${minute(g.t)}`).join(', '); if (scorers[side].textContent !== text) scorers[side].textContent = text; }
    for (const [key, r] of totalRows) { r.now.textContent = show(now[key], statOf(key)); r.full.textContent = show(full[key], statOf(key)); r.row.className = key === state.stat ? 'on' : ''; }
    const board = tr.leaderboard(state.stat, t), ids = board.map((b) => b.player.id).join();
    for (const b of board) { const r = boardRows.get(b.player.id); r.now.textContent = show(b.value, stat); r.row.className = b.player.id === p.id ? 'on' : ''; }
    if (ids !== order) { order = ids; const focus = $('board').contains(document.activeElement) ? document.activeElement : null; $('board').tBodies[0].append(...board.map((b) => boardRows.get(b.player.id).row)); focus?.focus({ preventScroll: true }); }
    const teams = tr.teamsAt(t); for (const c of compare) { const [a, b] = SIDES.map((x) => teams[x][c.key]), sum = a + b; c.a.textContent = a.toFixed(c.digits) + c.unit; c.b.textContent = b.toFixed(c.digits) + c.unit; c.x.style.width = `${sum ? (a / sum) * 100 : 50}%`; c.y.style.width = `${sum ? (b / sum) * 100 : 50}%`; }
  }
  function changed() {
    const p = tr.player(state.playerId), stat = statOf(state.stat); fullMax = tr.heatMax(p.id, state.stat, state.recent ? RECENT : 0); $('player').value = p.id; $('stat').value = state.stat; $('recent').value = state.recent ? '10' : '';
    $('who').replaceChildren(shirt(clubs[p.side], 40), h('div', {}, open ? h('b', {}, p.name) : h('a', { href: `${playerURL(p)}?season=${file.match.league}-${file.match.season}&stat=${state.stat}` }, p.name), h('p', {}, [p.number, p.position].filter(Boolean).join(', '))));
    $('boardHead').textContent = stat.label; $('boardNote').textContent = `${stat.help} Updates as the match plays.`; setParams({ player: String(p.id), stat: state.stat, heat: state.recent ? 10 : '' }); drawnAt = -1;
  }
  const pickPlayer = (pid) => { state.playerId = Number(pid); changed(); }, pickStat = (key) => { state.stat = key; changed(); };

  // ---------- Controls ----------
  for (const side of SIDES) $('player').append(h('optgroup', { label: clubs[side] }, ...tr.outfield.filter((p) => p.side === side).map((p) => new Option([p.number, p.name].filter(Boolean).join(' '), p.id))));
  statOptions($('stat'), tr.stats); $('player').onchange = (e) => pickPlayer(e.target.value); $('stat').onchange = (e) => pickStat(e.target.value); $('recent').onchange = (e) => { state.recent = e.target.value === '10'; changed(); }; $('showFade').onchange = () => { drawnAt = -1; }; $('time').max = tr.duration;
  const marks = data.goals.map((g) => { const m = h('button', { onclick: () => { stopReel(); goTo(g); }, title: `Watch from ${LEAD} seconds before this goal` }, shirt(clubs[g.side], 14), `${g.playerId ? tr.player(g.playerId).shortName : 'Own goal'}${g.ownGoal ? ' (og)' : ''}`); $('marks').append(m); return m; });
  function placeMarks() { const ends = [], width = $('marks').clientWidth; marks.forEach((m, i) => { const w = m.offsetWidth, x = Math.min(width - w, Math.max(0, (data.goals[i].t / tr.duration) * width - 7)); let r = ends.findIndex((e) => e < x); if (r < 0) r = ends.length; ends[r] = x + w + 6; m.style.left = `${x}px`; m.style.top = `${r * 21}px`; }); $('marks').style.height = `${ends.length * 21}px`; }
  new ResizeObserver(placeMarks).observe($('marks')); new ResizeObserver(() => { if (pitch.box.clientWidth !== wide) { wide = pitch.box.clientWidth; sizeTags(); } }).observe(pitch.box);
  const lines = matchLines(tr), now = createNow($('now'), tr, clubs, lines), moments = createMoments($('momentsTab'), tr, clubs, minute, (m) => { stopReel(); goTo(m); });
  const map = createCornerMap(tr, { clubs, onPick: (id) => pickPlayer(id) }), race = has('xg') ? createRace($('race'), tr, [clubs.home, clubs.away], bars, (t) => seek(t)) : { draw() {} }, shots = createShots($('shots'), tr, clubs);
  const setPlaying = (on) => { state.playing = on; drawnAt = -1; $('play').textContent = on ? 'Pause' : 'Play'; video.showPlaying(on); }, usingVideo = () => state.view === 'video' && video.linked;
  // Goals only: each one from a little before to a little after, then on to the next.
  let reel = -1; const reelButton = $('goals'), playGoal = (i) => { const g = data.goals[i]; if (!g) { reel = -1; seek(tr.duration); } else { goTo(g); reel = i; } if (reelButton) reelButton.textContent = reel < 0 ? 'Play the goals' : 'Stop'; }, stopReel = () => { if (reel >= 0) { reel = -1; reelButton.textContent = 'Play the goals'; } };
  if (reelButton) { reelButton.hidden = !data.goals.length; reelButton.onclick = () => { if (reel >= 0) { stopReel(); setPlaying(false); } else { $('speed').value = '1'; playGoal(0); } }; }
  const toggle = () => { if (state.view === 'video' && video.loaded) { video.paused ? video.play() : video.pause(); return; } if (!state.playing && state.t >= tr.duration) state.t = 0; setPlaying(!state.playing); };
  const video = open ? { linked: false, loaded: false, paused: true, floating: false, showPlaying() {}, pause() {}, turned: () => false, share: () => ({}) } : (await import('./video.js')).createVideo($('videoView'), { match, map, shared: /^[\w-]{11}$/.test(param('yt') ?? '') ? { ...videos[match.id], youtube: param('yt'), firstHalf: param('turn') ?? videos[match.id]?.firstHalf, points: (param('sync') ?? '').split('_').map((q) => q.split('-').map(Number)).filter((q) => q.length === 2 && q.every((n) => n >= 0)).map(([v, t]) => ({ v, t })) } : videos[match.id], seek: (t) => seek(t), play: (on) => { if (on) $('speed').value = '1'; setPlaying(on); }, toggle, time: () => state.t, turned: () => { drawnAt = -1; }, loopOn: (w) => loop(w) });
  function seek(t) { t = Math.min(tr.duration, Math.max(0, t)); if (usingVideo()) { video.seek(t); drawnAt = -1; } else { state.t = t; if (t >= tr.duration) setPlaying(false); } }
  /** Plays from a little before a moment, without crossing into the half before. */
  function goTo(m) { const kickOff = match.periods.findLast((p) => m.t >= p.start).start; seek(Math.max(kickOff, m.t - LEAD)); if (state.view === 'video' && video.loaded) video.play(); else setPlaying(true); if ($('stagepanel').getBoundingClientRect().top < -200) $('stagepanel').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' }); }
  $('play').onclick = toggle; $('speed').onchange = () => { drawnAt = -1; }; $('time').oninput = (e) => { stopReel(); seek(Number(e.target.value)); }; $('end').onclick = () => { stopReel(); seek(tr.duration); };
  for (const [box, parts] of [['showHeat', [pitch.canvas]], ['showBoxes', [boxes, pointers]], ['showMoves', [moves, ball.canvas]]]) $(box).onchange = (e) => parts.forEach((n) => { n.style.display = e.target.checked ? '' : 'none'; });
  for (const r of document.querySelectorAll('[name=view]')) r.onchange = () => { const v = r.value === 'video'; state.view = r.value; $('videoView').hidden = !v; (v ? $('videoView').firstChild : $('stage')).after($('now')); $('stage').hidden = $('layers').hidden = $('estimate').hidden = v; setPlaying(false); drawnAt = -1; setParams({ view: v ? 'video' : '' }); if (v) { if (!tabPicked) { document.querySelector('[value=momentsTab]').click(); tabPicked = false; } if (state.t >= tr.duration) state.t = 0; video.open(); } else video.pause(); };
  $('share').onclick = () => copyLink($('share'), { player: state.playerId, stat: state.stat, heat: state.recent ? 10 : '', t: Math.round(state.t), view: state.view === 'video' ? 'video' : '', ...(state.view === 'video' ? video.share() : {}) });
  // Space plays and pauses, arrows move 5 seconds, unless the visitor is using a control.
  document.addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, button, a, video, [role=region]')) return; if (e.key === ' ') { e.preventDefault(); toggle(); } if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); stopReel(); seek(state.t + (e.key === 'ArrowLeft' ? -5 : 5)); } });

  function tick() {
    const ms = performance.now(), gone = (ms - last) / 1000; last = ms;
    if (usingVideo()) { state.t = video.matchTime(); if (state.playing === video.paused) setPlaying(!video.paused); }
    else if (state.view === 'video' && video.loaded) { if (state.playing === video.paused) setPlaying(!video.paused); }
    else if (state.playing) { state.t = Math.min(tr.duration, state.t + gone * Number($('speed').value)); if (state.t >= tr.duration) setPlaying(false); if (reel >= 0 && state.t > data.goals[reel].t + 4) playGoal(reel + 1); }
    $('speed').disabled = state.view === 'video' && video.loaded;
    if (state.view === 'pitch' && (moving || state.t !== drawnAt)) moving = drawBoxes(state.t, 1 - Math.exp(-Math.min(0.1, gone) * 10));
    if (state.t !== drawnAt) {
      if (state.view === 'pitch') drawMoves(state.t);
      if (state.view === 'video' || video.floating) { const s = statOf(state.stat), p = tr.player(state.playerId); const points = heatPoints(state.t), n = points.reduce((sum, q) => sum + q.value, 0); map.draw(state.t, p.id, { points, most: fullMax, text: `${p.shortName}: ${show(n, s)} ${s.label.toLowerCase()}${state.recent ? ', last 10 min' : ''}`, speed: pace(), turned: video.turned(state.t) }); }
      $('time').value = state.t; race.draw(state.t); shots.draw(state.t); moments.draw(state.t);
      if (ms - textAt > 100 || !state.playing || drawnAt < 0) { if (state.view === 'pitch') pitch.heat(heatPoints(state.t), fullMax); drawText(state.t); textAt = ms; }
      drawnAt = state.t;
    }
    now.draw(state.t, pace(), state.playing);
  }
  let run = 0; function loop(w) { const mine = ++run, next = () => { if (mine !== run) return; tick(); w.requestAnimationFrame(next); }; w.requestAnimationFrame(next); }
  changed(); placeMarks(); sizeTags(); loop(window); $('stage').scrollLeft = ($('stage').scrollWidth - $('stage').clientWidth) / 2;
  if (open) { report(tr, clubs, minute, { play: (g) => { $('speed').value = '1'; stopReel(); goTo(g); $('stagepanel').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); }, follow: (id) => { pickPlayer(id); $('stagepanel').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' }); } }); if (param('goals') && data.goals.length) reelButton.click(); }
  if (!open && param('view') === 'video') document.querySelector('[name=view][value=video]').click();
}
