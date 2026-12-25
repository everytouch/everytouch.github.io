// The Video view: the match footage with the heatmap map in the top right corner.
// Footage can be a file, a YouTube link, or something playing elsewhere (the map then floats in its own window).
// data/videos.json can give a match a video for every visitor. See README.md.
import { h } from './site.js';
import { videoToMatchTime, matchToVideoTime, clockToTime, filmTurned } from './engine.js';

export const youtubeId = (text) => {
  let u;
  try {
    u = new URL(text.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, ''),
    path = u.pathname.split('/');
  const id =
    host === 'youtu.be'
      ? path[1]
      : host === 'youtube.com'
        ? path[1] === 'watch'
          ? u.searchParams.get('v')
          : ['live', 'embed'].includes(path[1])
            ? path[2]
            : null
        : null;
  return /^[\w-]{11}$/.test(id ?? '') ? id : null;
};
let api;
const youtubeApi = () =>
  (api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    document.head.append(
      h('script', {
        src: 'https://www.youtube.com/iframe_api',
        onerror: () => {
          api = null;
          reject(new Error('blocked'));
        },
      }),
    );
  }));

/** app: { match, map, shared, seek(t), play(on), toggle, loopOn(window), time() }. A guided story also passes `start`, its own first screen, and gets no other controls. */
export function createVideo(root, app) {
  const { match, map, shared } = app,
    { periods } = match,
    key = `video:${match.id}`;
  const load = () => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? {};
    } catch {
      return {};
    }
  };
  let player = null,
    points = [],
    source = '',
    floating = null,
    leftFirst = false;
  const save = () => {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          ...load(),
          [source]: points,
          [`${source}:turned`]: leftFirst,
          ...(kind === 'youtube' ? { youtube: source } : {}),
        }),
      );
    } catch {
      /* private browsing */
    }
  };
  let kind = 'none';

  // ---------- Start screen ----------
  const error = h('p', { className: 'error', role: 'alert' }),
    file = h('input', { type: 'file', accept: 'video/*', id: 'file', className: 'hiddenFile' }),
    url = h('input', {
      type: 'url',
      placeholder: 'Paste a YouTube link…',
      name: 'video',
      autocomplete: 'off',
      spellcheck: false,
      ariaLabel: 'YouTube link',
    });
  const start =
    app.start ??
    h(
      'div',
      { className: 'start' },
      h('h3', {}, 'Watch the match with the heatmap in the corner'),
      h(
        'div',
        { className: 'way' },
        h('label', { className: 'button main', htmlFor: 'file' }, 'Open a recording'),
        file,
        h('span', {}, 'Or drop a video file here. It stays on your computer.'),
      ),
      h(
        'form',
        {
          className: 'way',
          onsubmit: (e) => {
            e.preventDefault();
            const id = youtubeId(url.value);
            if (id) openYouTube(id);
            else
              error.textContent =
                'That is not a YouTube video link. Copy the link from the video page and paste it here.';
          },
        },
        url,
        h('button', { type: 'submit' }, 'Load'),
      ),
      h(
        'div',
        { className: 'way' },
        h('button', { onclick: () => elsewhere() }, 'Watching somewhere else'),
        h(
          'span',
          {},
          'documentPictureInPicture' in window
            ? 'The map floats on top of any site or app.'
            : 'The map opens in a small window. Use Chrome or Edge on a computer to keep it on top.',
        ),
      ),
      ...(shared?.watch
        ? [
            h(
              'p',
              {},
              h(
                'a',
                { href: shared.watch, target: '_blank', rel: 'noopener' },
                `Full replay on ${new URL(shared.watch).hostname.replace('www.', '')}`,
              ),
              ' (may need an account)',
            ),
          ]
        : []),
      error,
    );
  const screen = h('div', { className: 'screen' }, start),
    theatre = h('div', { className: 'theatre' }, screen, map.node);
  theatre.dataset.size = 'small';

  // ---------- Lining up ----------
  const half = h('select', { ariaLabel: 'Half' }, new Option('First half', 0), new Option('Second half', 1)),
    clock = h('input', {
      type: 'text',
      placeholder: '12:34',
      inputMode: 'text',
      name: 'clock',
      ariaLabel: 'Clock on screen',
      maxLength: 8,
      autocomplete: 'off',
    }),
    status = h('p', { role: 'status' });
  const setup = h('button', { type: 'button', hidden: true, onclick: () => showSetup(sync.hidden) }),
    bothHalves = () => new Set(points.map((p) => (p.t >= periods[1].start ? 1 : 0))).size === 2;
  /** The lining-up controls stay out of the way once both halves are done. */
  function showSetup(on) {
    sync.hidden = !on;
    setup.textContent = on ? 'Hide timing' : 'Fix timing';
    setup.ariaExpanded = String(on);
  }
  const nudge = (label, by, title) => h('button', { type: 'button', title, onclick: () => shift(by) }, label),
    after = h(
      'span',
      { className: 'after', hidden: true },
      nudge('−1s', -1, 'Use this if the map is ahead of the video'),
      nudge('+1s', 1, 'Use this if the map is behind the video'),
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            points = [];
            save();
            tell();
          },
        },
        'Start over',
      ),
    );
  const sync = h(
    'form',
    {
      className: 'sync',
      hidden: true,
      onsubmit: (e) => {
        e.preventDefault();
        line();
      },
    },
    h('label', {}, 'Clock on screen '),
    half,
    clock,
    h('button', { className: 'main' }, 'Line up'),
    after,
    status,
  );
  clock.oninput = () => {
    const m = parseInt(clock.value, 10);
    if (m < 45) half.value = 0;
    else if (m > 45 && !clock.value.includes('+')) half.value = 1;
  };
  function tell(problem) {
    if (problem) showSetup(true);
    after.hidden = kind !== 'clock' && !points.length;
    after.lastChild.hidden = kind === 'clock';
    status.className = problem ? 'error' : '';
    const halves = new Set(points.map((p) => (p.t >= periods[1].start ? 1 : 0)));
    status.textContent =
      problem ??
      (kind === 'clock'
        ? 'Type the time on your TV or player, then press Line up. The map runs from there. If you pause the match, pause the map too.'
        : !points.length
          ? 'Pause anywhere, type the match clock you see in the picture, and press Line up.'
          : halves.size === 2
            ? 'Lined up in both halves. If the video skips, line it up again after the cut.'
            : `Lined up. ${halves.has(0) ? 'Do this once more in the second half.' : 'Do this once in the first half too if you go back to it.'} For highlights, line it up after each cut.`);
  }
  function line() {
    const t = clockToTime(clock.value, Number(half.value), periods);
    if (t === null) {
      tell(
        /^\s*\d/.test(clock.value)
          ? `The ${half.selectedOptions[0].text.toLowerCase()} did not have that time. Check the clock and the half.`
          : 'Type the time as it looks on screen, such as 12:34.',
      );
      return;
    }
    if (kind === 'clock') {
      app.seek(t);
      app.play(true);
      tell();
      return;
    }
    const v = player.time();
    points = [...points.filter((p) => Math.abs(p.v - v) > 3), { v, t }].sort((a, b) => a.v - b.v);
    save();
    clock.value = '';
    tell();
  }
  function shift(by) {
    if (kind === 'clock') {
      app.seek(Math.max(0, app.time() + by));
      return;
    }
    const v = player.time(),
      p = points.findLast((q) => q.v <= v) ?? points[0];
    if (p) {
      p.t = Math.max(0, p.t + by);
      save();
    }
  }

  // ---------- Tools ----------
  const size = h(
    'select',
    {
      onchange: () => {
        theatre.dataset.size = size.value;
      },
    },
    new Option('Small', 'small'),
    new Option('Medium', 'medium'),
    new Option('Large', 'large'),
    new Option('Hidden', 'hidden'),
  );
  const pop = h('button', { onclick: () => (floating ? floating.close() : float()) }, 'Float the map'),
    full = h(
      'button',
      {
        onclick: () =>
          document.fullscreenElement
            ? document.exitFullscreen()
            : theatre.requestFullscreen?.().catch(() => {
                tell('This browser did not allow full screen.');
              }),
      },
      'Full screen',
    ),
    change = h('button', { onclick: () => reset() }, 'Change video'),
    turn = h(
      'button',
      {
        title: 'Use this if the teams attack the other way in the video',
        onclick: () => {
          leftFirst = !leftFirst;
          save();
          app.turned?.();
        },
      },
      'Turn the map around',
    );
  const tools = h(
    'div',
    { className: 'tools' },
    h('label', { className: 'quiet' }, 'Map ', size),
    turn,
    pop,
    full,
    setup,
    change,
  );
  root.append(theatre, ...(app.start ? [] : [sync, tools]));
  if (app.start) {
    theatre.classList.add('beside');
    theatre.dataset.size = 'medium';
  }

  // ---------- Sources ----------
  function reset() {
    player?.close();
    player = null;
    kind = 'none';
    points = [];
    source = '';
    screen.replaceChildren(start);
    if (!app.start) theatre.classList.remove('beside');
    leftFirst = false;
    setup.hidden = sync.hidden = change.hidden = full.hidden = true;
    error.textContent = '';
    file.value = '';
  }
  function ready(type, name, p, known) {
    player = p;
    kind = type;
    source = name;
    points = known ?? load()[name] ?? [];
    leftFirst = load()[`${name}:turned`] ?? (known && shared?.firstHalf === 'left') ?? false;
    setup.hidden = change.hidden = full.hidden = false;
    showSetup(!bothHalves());
    error.textContent = '';
    app.play(false);
    tell();
  }
  function openFile(f) {
    if (!f) return;
    if (!f.type.startsWith('video/')) {
      error.textContent = 'That is not a video file.';
      return;
    }
    reset();
    const src = URL.createObjectURL(f),
      v = h('video', { controls: true, src, playsInline: true });
    v.setAttribute('controlslist', 'nofullscreen');
    v.disablePictureInPicture = true;
    screen.replaceChildren(v);
    v.onerror = () => {
      reset();
      error.textContent = 'This browser cannot play that file. Try an MP4.';
    };
    ready('file', `${f.name}:${f.size}`, {
      time: () => v.currentTime,
      length: () => v.duration || Infinity,
      seek: (t) => {
        v.currentTime = t;
      },
      paused: () => v.paused,
      play: () => v.play(),
      pause: () => v.pause(),
      close: () => {
        v.onerror = null;
        v.pause();
        URL.revokeObjectURL(src);
      },
    });
  }
  async function openYouTube(id, known, from = 0) {
    reset();
    error.textContent = 'Loading the video…';
    let YT;
    try {
      YT = await youtubeApi();
    } catch {
      error.textContent = 'YouTube did not load. Check your connection or ad blocker, then load the link again.';
      app.failed?.();
      return;
    }
    let started = false;
    const spot = h('div', {});
    screen.replaceChildren(spot);
    theatre.classList.add('beside'); // YouTube does not allow anything over its player
    const p = new YT.Player(spot, {
      videoId: id,
      host: 'https://www.youtube-nocookie.com',
      playerVars: { playsinline: 1, rel: 0, fs: 0, ...(from ? { start: Math.floor(from) } : {}) },
      events: {
        onReady: () => {
          started = true;
          ready(
            'youtube',
            id,
            {
              time: () => p.getCurrentTime(),
              length: () => p.getDuration() || Infinity,
              seek: (t) => p.seekTo(t, true),
              paused: () => ![1, 3].includes(p.getPlayerState()),
              /* 1 playing, 3 loading the next bit */ play: () => p.playVideo(),
              pause: () => p.pauseVideo(),
              close: () => p.destroy(),
            },
            known,
          );
          app.ready?.();
        },
        onError: () => {
          started = true;
          reset();
          error.textContent =
            'YouTube will not play that video here. The owner may have turned off playback on other sites. Try another link.';
          app.failed?.();
        },
      },
    });
    const box = screen.firstChild; // a player that never answers would leave the visitor waiting for good
    setTimeout(() => {
      if (started || screen.firstChild !== box) return;
      reset();
      error.textContent = 'YouTube did not answer. Check your connection, then load the link again.';
      app.failed?.();
    }, 20000);
  }
  function elsewhere() {
    reset();
    kind = 'clock';
    screen.replaceChildren(
      h(
        'div',
        { className: 'start' },
        h('h3', {}, 'The map is ready to follow your match'),
        h('p', {}, 'Start the match wherever you watch it, then line up the clock below.'),
      ),
    );
    change.hidden = false;
    sync.hidden = false;
    tell();
    float();
  }

  // ---------- Floating map ----------
  async function float() {
    let w = null;
    try {
      w = await window.documentPictureInPicture?.requestWindow({ width: 440, height: 372 });
    } catch {
      /* not allowed here, use a normal small window */
    }
    w ??= window.open('', 'map', 'popup,width=440,height=372');
    if (!w) {
      tell('The browser blocked the map window. Allow pop-ups for this site, then press Float the map.');
      return;
    }
    for (const l of document.querySelectorAll('link[rel=stylesheet]'))
      w.document.head.append(h('link', { rel: 'stylesheet', href: l.href }));
    w.document.title = 'Heatmap';
    w.document.body.className = 'floating';
    const toggle = h('button', { className: 'main', onclick: () => app.toggle() }, 'Play');
    w.document.body.replaceChildren(
      map.node,
      h(
        'div',
        { className: 'tools' },
        toggle,
        h('button', { onclick: () => app.seek(Math.max(0, app.time() - 1)) }, '1s back'),
        h('button', { onclick: () => app.seek(app.time() + 1) }, '1s forward'),
      ),
    );
    floating = { close: () => w.close(), toggle };
    pop.textContent = 'Put the map back';
    theatre.classList.add('away');
    app.loopOn(w); // the page itself may be hidden behind the match
    w.addEventListener('pagehide', () => {
      floating = null;
      theatre.append(map.node);
      theatre.classList.remove('away');
      pop.textContent = 'Float the map';
      app.loopOn(window);
    });
  }

  file.onchange = () => openFile(file.files[0]);
  theatre.ondragover = (e) => {
    e.preventDefault();
    theatre.classList.add('drop');
  };
  theatre.ondragleave = () => theatre.classList.remove('drop');
  theatre.ondrop = (e) => {
    e.preventDefault();
    theatre.classList.remove('drop');
    openFile(e.dataTransfer.files[0]);
  };
  const kickOffs = () => shared.points ?? shared.kickoffs?.map((v, i) => ({ v, t: periods[i].start }));
  reset();
  let opened = false;
  return {
    /** First time the view opens: bring back the last YouTube video, or the one the site provides. */
    open() {
      if (opened) return;
      opened = true;
      const last = load().youtube;
      if (/^[\w-]{11}$/.test(shared?.youtube ?? '')) openYouTube(shared.youtube, kickOffs());
      else if (/^[\w-]{11}$/.test(last ?? '')) openYouTube(last);
    },
    /** Loads the site's own film at a match time. Used by the guided stories. */
    openAt(t) {
      openYouTube(shared.youtube, kickOffs(), matchToVideoTime(t, kickOffs(), periods) ?? 0);
    },
    turned: (t) => filmTurned(t, periods, leftFirst) && kind !== 'none',
    /** What a link needs to open this video lined up the same way. Files stay on this computer, so they cannot be shared. */
    share: () =>
      kind === 'youtube'
        ? {
            yt: source,
            sync: points.map((p) => `${p.v.toFixed(1)}-${p.t.toFixed(1)}`).join('_'),
            turn: leftFirst ? 'left' : 'right',
          }
        : {},
    get linked() {
      return !!player && points.length > 0;
    },
    get loaded() {
      return !!player;
    },
    get floating() {
      return !!floating;
    },
    showPlaying(on) {
      if (floating) floating.toggle.textContent = on ? 'Pause' : 'Play';
    },
    matchTime: () => videoToMatchTime(player.time(), points, periods),
    seek(t) {
      const v = matchToVideoTime(t, points, periods, player.length());
      if (v === null) tell('This video does not show that moment, or that half is not lined up yet.');
      else {
        player.seek(v);
        tell();
      }
    },
    /** Moves the map a second back or on, when it runs ahead of the film or behind it. */
    nudge: shift,
    get paused() {
      return player ? player.paused() : true;
    },
    play: () => {
      player?.play();
      if (kind !== 'none') tell();
    },
    pause: () => player?.pause(),
  };
}
