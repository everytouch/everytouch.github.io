// Graphics painted on the grass in the film. They are drawn in metres on the real pitch and seen through the camera, then only the green
// pixels take the paint, so players walk over it. One picture at a time: a run, a team's shape, the space each player has, or a heatmap.
import { h } from './site.js';
import { heatGrid } from './engine.js';
import { LENGTH, WIDTH, area, cells, hull, toFilm, toPitch } from './ground.js';
const TRAIL = 6,
  RUN = 15,
  FAST = 20,
  HOT = [
    [0, 255, 216, 61],
    [0.55, 255, 138, 36],
    [1, 226, 42, 28],
  ],
  SMALL = 4;
const pace = (kmh) => (kmh >= FAST ? '#ff5a36' : kmh >= RUN ? '#ffd83d' : '#ffffff');
/** Whole numbers for places a camera can only judge to about half a metre. */
const metres = (m) => `${Math.round(m)}\u00a0m`;

const SHADER = `precision mediump float; varying vec2 at; uniform sampler2D film, paint; uniform vec4 crop; uniform vec2 texel; uniform float keyed;
vec3 see(vec2 p) { return texture2D(film, crop.xy + at * crop.zw + p * texel).rgb; }
void main() {
  vec4 p = texture2D(paint, at); if (p.a < 0.004) { gl_FragColor = vec4(0.0); return; } if (keyed < 0.5) { gl_FragColor = p; return; }
  vec3 c = see(vec2(0.0)) * 0.4 + (see(vec2(1.0, 0.0)) + see(vec2(-1.0, 0.0)) + see(vec2(0.0, 1.0)) + see(vec2(0.0, -1.0))) * 0.15;
  float grass = smoothstep(0.08, 0.22, (c.g - max(c.r, c.b)) / max(c.g, 0.08)), light = dot(c, vec3(0.3, 0.6, 0.1));
  gl_FragColor = vec4(p.rgb * clamp(0.72 + light * 0.75, 0.7, 1.12), p.a) * grass;
}`;
/** The visible canvas: paint in, film in, painted grass out. Null where the browser has no WebGL. */
function mixer(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const make = (kind, code) => {
      const s = gl.createShader(kind);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      return s;
    },
    program = gl.createProgram();
  gl.attachShader(
    program,
    make(
      gl.VERTEX_SHADER,
      'attribute vec2 p; varying vec2 at; void main() { at = vec2(p.x, 1.0 - p.y); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }',
    ),
  );
  gl.attachShader(program, make(gl.FRAGMENT_SHADER, SHADER));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = (n) => gl.getUniformLocation(program, n);
  ['film', 'paint'].forEach((n, i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, v] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.uniform1i(at(n), i);
  });
  const [crop, texel, keyed] = [at('crop'), at('texel'), at('keyed')];
  return (film, ink, box) => {
    const seen = film.readyState > 1;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(keyed, seen ? 1 : 0);
    gl.uniform4f(crop, ...box);
    if (seen) {
      gl.uniform2f(texel, 1 / film.videoWidth, 1 / film.videoHeight);
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, film);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
}

/** Lives inside the stage, between the film and the boxes. */
export function createPaint(film, size) {
  let shown = h('canvas', { className: 'grasspaint' }),
    ink = document.createElement('canvas'),
    mix = mixer(shown);
  const tags = h('div', { className: 'grasstags' });
  if (!mix) shown = ink = h('canvas', { className: 'grasspaint' });
  shown.setAttribute('aria-hidden', 'true');
  tags.setAttribute('aria-hidden', 'true');
  film.after(shown, tags);
  const c = ink.getContext('2d'),
    labels = [];

  // ---------- Drawing in metres ----------
  /** Straight on the pitch is slightly curved in the film, so long edges get points along the way. */
  const trace = (list, closed) => {
    const n = list.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = list[i],
        b = list[(i + 1) % n],
        cuts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
      for (let k = i ? 1 : 0; k <= cuts; k++) {
        const p = toFilm(a[0] + ((b[0] - a[0]) * k) / cuts, a[1] + ((b[1] - a[1]) * k) / cuts);
        i || k ? c.lineTo(...p) : c.moveTo(...p);
      }
    }
    if (closed) c.closePath();
  };
  const fill = (list, colour, alpha) => {
    if (list.length < 3) return;
    c.globalAlpha = alpha;
    c.fillStyle = colour;
    c.beginPath();
    trace(list, true);
    c.fill();
  };
  /** A painted line with a real width, so it gets thinner further away. */
  const line = (a, b, width, colour, alpha) => {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      n = Math.hypot(dx, dy) || 1,
      x = ((-dy / n) * width) / 2,
      y = ((dx / n) * width) / 2;
    fill(
      [
        [a[0] + x, a[1] + y],
        [b[0] + x, b[1] + y],
        [b[0] - x, b[1] - y],
        [a[0] - x, a[1] - y],
      ],
      colour,
      alpha,
    );
  };
  const dashed = (a, b, width, colour, alpha, on = 0.9, off = 0.6) => {
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]),
      at = (d) => [a[0] + ((b[0] - a[0]) * d) / n, a[1] + ((b[1] - a[1]) * d) / n];
    for (let d = 0; d < n; d += on + off) line(at(d), at(Math.min(n, d + on)), width, colour, alpha);
  };
  const round = ([x, y], r) =>
    Array.from({ length: 36 }, (_, i) => [x + r * Math.cos((i * Math.PI) / 18), y + r * Math.sin((i * Math.PI) / 18)]);
  const ring = (at, r, width, colour, alpha) => {
    c.globalAlpha = alpha;
    c.fillStyle = colour;
    c.beginPath();
    trace(round(at, r), true);
    trace(round(at, r - width).reverse(), true);
    c.fill('evenodd');
  };
  const arrow = (a, b, colour) => {
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]),
      u = [(b[0] - a[0]) / n, (b[1] - a[1]) / n],
      neck = [b[0] - u[0] * 1.1, b[1] - u[1] * 1.1];
    line(a, neck, 0.35, colour, 0.95);
    fill(
      [b, [neck[0] - u[1] * 0.75, neck[1] + u[0] * 0.75], [neck[0] + u[1] * 0.75, neck[1] - u[0] * 0.75]],
      colour,
      0.95,
    );
  };

  // ---------- The four pictures ----------
  const place = (p, f) => {
    const last = p.v.length - 1,
      g = Math.max(0, Math.min(last, f)),
      i = Math.floor(g),
      j = Math.min(last, i + 1),
      k = g - i;
    return [0, 1].map((n) => (p.pos[i * 2 + n] + (p.pos[j * 2 + n] - p.pos[i * 2 + n]) * k) / 10);
  };
  const speed = (p, f) => (p.v[Math.max(0, Math.min(p.v.length - 1, Math.floor(f)))] / 10) * 3.6; // the same step as the panel beside the film
  const DRAW = {
    run({ me, people, f, fps }, say) {
      const here = place(me, f),
        first = Math.max(0, Math.ceil(f - TRAIL * fps)),
        steps = [...Array.from({ length: Math.max(0, Math.ceil(f) - first) }, (_, i) => first + i), f];
      for (let i = 1; i < steps.length; i++) {
        const age = (f - steps[i]) / (TRAIL * fps);
        line(place(me, steps[i - 1]), place(me, steps[i]), 0.55, pace(speed(me, steps[i])), 0.9 * (1 - age) ** 0.8);
      }
      const near = people
          .filter((q) => q.team !== me.team)
          .map((q) => ({ q, at: place(q, f) }))
          .map((x) => ({ ...x, d: Math.hypot(x.at[0] - here[0], x.at[1] - here[1]) }))
          .sort((a, b) => a.d - b.d)[0],
        u = near.d > 0.1 ? [(near.at[0] - here[0]) / near.d, (near.at[1] - here[1]) / near.d] : [0, 0];
      if (near.d > 2.6)
        dashed(
          [here[0] + u[0] * 1.3, here[1] + u[1] * 1.3],
          [near.at[0] - u[0] * 0.8, near.at[1] - u[1] * 0.8],
          0.16,
          '#ffffff',
          0.85,
        );
      ring(near.at, 0.8, 0.16, '#ffffff', 0.85);
      const kmh = speed(me, f),
        a = place(me, f - fps * 0.4),
        b = place(me, f + fps * 0.4),
        v = [(b[0] - a[0]) / 0.8, (b[1] - a[1]) / 0.8],
        fastness = Math.hypot(...v);
      ring(here, 1.05, 0.17, '#ffd83d', 1);
      if (fastness > 1.6)
        arrow(
          [here[0] + (v[0] / fastness) * 1.4, here[1] + (v[1] / fastness) * 1.4],
          [here[0] + (v[0] / fastness) * (2.2 + fastness * 0.3), here[1] + (v[1] / fastness) * (2.2 + fastness * 0.3)],
          pace(kmh),
        );
      say(here, `${kmh.toFixed(0)}\u00a0km/h`, 'main');
      if (near.d > 5) say([(here[0] + near.at[0]) / 2, (here[1] + near.at[1]) / 2], metres(near.d), 'mid');
      return `${me.name} is moving at ${kmh.toFixed(0)}\u00a0km/h. Nearest opponent: ${near.q.name}, ${metres(near.d)} away. The trail is the last ${TRAIL} seconds: yellow from ${RUN}\u00a0km/h, red from ${FAST}.`;
    },
    shape({ me, people, f, teams, middle }, say) {
      const side = people.filter((p) => p.team === me.team && !p.keeper).map((p) => place(p, f)),
        round = hull(side),
        paint = teams[me.team].colour,
        xs = side.map((p) => p[0]),
        ys = side.map((p) => p[1]),
        [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      fill(round, paint, 0.38);
      round.forEach((p, i) => line(p, round[(i + 1) % round.length], 0.3, '#ffffff', 0.95));
      for (const p of side) ring(p, 0.9, 0.2, '#ffffff', 0.95);
      const low = Math.max(0.6, y1 - 2.2),
        far = x2 + 2.2 < LENGTH ? x2 + 2.2 : x1 - 2.2,
        tick = (a, b) => line(a, b, 0.2, '#ffd83d', 1);
      tick([x1, low], [x2, low]);
      tick([x1, low - 0.8], [x1, low + 0.8]);
      tick([x2, low - 0.8], [x2, low + 0.8]);
      tick([far, y1], [far, y2]);
      tick([far - 0.8, y1], [far + 0.8, y1]);
      tick([far - 0.8, y2], [far + 0.8, y2]);
      say(middle([x1, low], [x2, low]), `${metres(x2 - x1)} long`, 'mid');
      say(middle([far, y1], [far, y2]), `${metres(y2 - y1)} wide`, 'mid');
      return `${teams[me.team].name} without their goalkeeper: ${metres(x2 - x1)} long, ${metres(y2 - y1)} wide, ${Math.round(area(round)).toLocaleString('en-US')}\u00a0m² inside the outline.`;
    },
    space({ me, people, f, teams }, say) {
      const at = people.map((p) => place(p, f)),
        all = cells(at),
        sums = [0, 0],
        mine = people.indexOf(me);
      all.forEach((shape, i) => {
        sums[people[i].team] += area(shape);
        fill(shape, teams[people[i].team].colour, i === mine ? 0.6 : 0.36);
      });
      all.forEach((shape) => shape.forEach((p, i) => line(p, shape[(i + 1) % shape.length], 0.14, '#ffffff', 0.55)));
      all[mine].forEach((p, i) => line(p, all[mine][(i + 1) % all[mine].length], 0.4, '#ffd83d', 1));
      say(at[mine], `${Math.round(area(all[mine]))}\u00a0m²`, 'main');
      const part = Math.round((sums[0] / (sums[0] + sums[1])) * 100);
      return `Each patch belongs to the nearest player. ${teams[0].name} ${part}%, ${teams[1].name} ${100 - part}%.`;
    },
    heat({ me, f, fps }) {
      warm(me, Math.floor(f / fps));
      c.globalAlpha = 1;
      c.imageSmoothingEnabled = true;
      c.drawImage(hot, 0, 0, size[0], size[1]);
      ring(place(me, f), 1.05, 0.17, '#ffd83d', 1);
      return `Where ${me.name} has been so far. Redder means longer.`;
    },
  };
  // The heatmap covers the whole film picture at a quarter of its size, and is worked out again once a second.
  const hot = document.createElement('canvas'),
    W = (hot.width = Math.round(size[0] / SMALL)),
    H = (hot.height = Math.round(size[1] / SMALL)),
    hc = hot.getContext('2d');
  let ground = null,
    warmed = '';
  function warm(me, second) {
    const key = `${me.name}|${second}`;
    if (key === warmed) return;
    warmed = key;
    ground ??= Float32Array.from({ length: W * H * 2 }, (_, i) => {
      const n = i >> 1,
        p = toPitch(((n % W) + 0.5) * SMALL, (Math.floor(n / W) + 0.5) * SMALL),
        ok = p && p[0] >= 0 && p[0] <= LENGTH && p[1] >= 0 && p[1] <= WIDTH;
      return !ok ? -1 : i & 1 ? p[1] : p[0];
    });
    const { cols, rows, values } = heatGrid(me.spots.slice(0, second + 1)),
      top = Math.max(
        me.most * 0.35,
        values.reduce((a, b) => Math.max(a, b), 0),
      ),
      pic = hc.createImageData(W, H),
      get = (x, y) => values[Math.max(0, Math.min(rows - 1, y)) * cols + Math.max(0, Math.min(cols - 1, x))];
    for (let i = 0; i < W * H; i++) {
      if (ground[i * 2] < 0) continue;
      const x = (ground[i * 2] / LENGTH) * cols - 0.5,
        y = (1 - ground[i * 2 + 1] / WIDTH) * rows - 0.5,
        a = Math.floor(x),
        b = Math.floor(y),
        u = x - a,
        v = y - b,
        t = Math.min(
          1,
          ((get(a, b) * (1 - u) + get(a + 1, b) * u) * (1 - v) +
            (get(a, b + 1) * (1 - u) + get(a + 1, b + 1) * u) * v) /
            top,
        );
      if (t < 0.03) continue;
      const k = HOT.findIndex(([s]) => s >= t),
        [p, q] = [HOT[k - 1], HOT[k]],
        m = (t - p[0]) / (q[0] - p[0]);
      for (let j = 1; j < 4; j++) pic.data[i * 4 + j - 1] = p[j] + (q[j] - p[j]) * m;
      pic.data[i * 4 + 3] = 215 * Math.min(1, t * 1.6);
    }
    hc.putImageData(pic, 0, 0);
  }

  return {
    /** Paints one moment. Returns a sentence that says the same thing in words. */
    draw(mode, now) {
      const { left, top, scale, width, height } = now,
        dpr = Math.min(2, devicePixelRatio || 1),
        w = Math.round(width * dpr),
        high = Math.round(height * dpr);
      shown.hidden = tags.hidden = !DRAW[mode];
      if (!DRAW[mode] || !w) return '';
      for (const x of new Set([ink, shown]))
        if (x.width !== w || x.height !== high) {
          x.width = w;
          x.height = high;
        }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, w, high);
      c.setTransform(scale * dpr, 0, 0, scale * dpr, -left * scale * dpr, -top * scale * dpr);
      let used = 0;
      const say = (at, words, kind) => {
        const tag = (labels[used] ??= tags.appendChild(h('span', {}))),
          [u, v] = toFilm(...at),
          x = (u - left) * scale,
          y = (v - top) * scale;
        used++;
        tag.textContent = words;
        tag.className = kind;
        const half = words.length * 3.6 + 8,
          put = Math.max(half, Math.min(width - half, x));
        tag.hidden = x < 0 || x > width || y < 0 || y > height;
        tag.style.transform = `translate(${put.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,${kind === 'main' ? '9px' : '-50%'})`;
      };
      // The middle of the part of a line that is in the picture, so its label is too.
      const middle = (a, b) => {
        const at = Array.from({ length: 41 }, (_, i) => [
            a[0] + ((b[0] - a[0]) * i) / 40,
            a[1] + ((b[1] - a[1]) * i) / 40,
          ]),
          seen = at.filter((p) => {
            const [u, v] = toFilm(...p),
              x = (u - left) * scale,
              y = (v - top) * scale;
            return x > 48 && x < width - 48 && y > 14 && y < height - 14;
          });
        return (seen.length ? seen : at)[(seen.length || 41) >> 1];
      };
      const words = DRAW[mode]({ ...now, middle }, say);
      labels.slice(used).forEach((t) => {
        t.hidden = true;
      });
      c.globalAlpha = 1;
      if (mix) mix(film, ink, [left / size[0], top / size[1], width / scale / size[0], height / scale / size[1]]);
      return words;
    },
    remove() {
      shown.remove();
      tags.remove();
    },
  };
}
