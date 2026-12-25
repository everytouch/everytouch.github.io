// A small Python for the Physics Lab: enough of the language to write a simulation.
// It reads the program itself and never turns it into JavaScript, so a program can only do sums, keep lists, print, and draw with the tools it is given.
export class Trouble extends Error {
  constructor(message, line) {
    super(message);
    this.line = line;
  }
}

const WORDS = new Set(
  'and or not if elif else while for in def return break continue pass from import global True False None is'.split(
    ' ',
  ),
);
const MISSING = new Set(
  'class try except finally with raise yield del assert nonlocal lambda async await match'.split(' '),
);
const OPS = [
  '**=',
  '//=',
  '**',
  '//',
  '==',
  '!=',
  '<=',
  '>=',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '->',
  ':=',
  ...'+-*/%()[]{}<>=,:.@&|^~;!',
];
const LOOKALIKE = {
  '−': '-',
  '–': '-',
  '—': '-',
  '×': '*',
  '·': '*',
  '÷': '/',
  '“': '"',
  '”': '"',
  '‘': "'",
  '’': "'",
  '²': '**2',
  '³': '**3',
  '√': 'sqrt()',
  '≤': '<=',
  '≥': '>=',
  '≠': '!=',
};

/** Cuts the program into pieces: names, numbers, texts, signs, and the ends of lines and blocks. */
function read(source, line = 1) {
  const out = [],
    levels = [0];
  let i = 0,
    depth = 0,
    fresh = true;
  const fail = (message) => {
      throw new Trouble(message, line);
    },
    add = (kind, value, at = line) => out.push({ kind, value, line: at }),
    match = (re) => {
      re.lastIndex = i;
      const m = re.exec(source);
      if (m) i = re.lastIndex;
      return m?.[0];
    };
  while (i < source.length) {
    if (fresh && !depth) {
      let n = 0;
      while (source[i] === ' ' || source[i] === '\t') {
        n += source[i] === '\t' ? 4 - (n % 4) : 1;
        i++;
      }
      if (source[i] === '#') match(/[^\n]*/y);
      if (i >= source.length) break;
      if (source[i] === '\n') {
        i++;
        line++;
        continue;
      }
      if (n > levels.at(-1)) {
        levels.push(n);
        add('in');
      }
      while (n < levels.at(-1)) {
        levels.pop();
        add('out');
      }
      if (n !== levels.at(-1))
        fail('This line starts further in or out than the lines around it. Line it up with them.');
      fresh = false;
    }
    const c = source[i];
    if (c === '\n') {
      if (!depth) {
        add('line');
        fresh = true;
      }
      line++;
      i++;
      continue;
    }
    if (c === ' ' || c === '\t') {
      i++;
      continue;
    }
    if (c === '#') {
      match(/[^\n]*/y);
      continue;
    }
    if (c === '\\' && source[i + 1] === '\n') {
      i += 2;
      line++;
      continue;
    }
    const start = line,
      f = /[fF]/.test(c) && /["']/.test(source[i + 1] ?? '');
    if (f || c === '"' || c === "'") {
      if (f) i++;
      const q = source[i],
        long = source.startsWith(q.repeat(3), i),
        close = long ? q.repeat(3) : q;
      let text = '';
      i += close.length;
      while (!source.startsWith(close, i)) {
        if (i >= source.length || (!long && source[i] === '\n')) {
          line = start;
          fail(`This text has no closing ${close}`);
        }
        if (source[i] === '\n') line++;
        if (source[i] === '\\') {
          const e = source[i + 1];
          text += { n: '\n', t: '\t' }[e] ?? e ?? '';
          i += 2;
        } else text += source[i++];
      }
      i += close.length;
      add(f ? 'format' : 'text', text, start);
      continue;
    }
    const number = match(/(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?/y);
    if (number) {
      const next = source.slice(i).match(/^[\p{L}_][\p{L}\p{N}_]*/u)?.[0];
      if (next && !WORDS.has(next)) fail(`${number}${next} is not a name. To multiply, write ${number} * ${next}.`);
      add('number', Number(number.replaceAll('_', '')));
      continue;
    }
    const name = match(/[\p{L}_][\p{L}\p{N}_]*/uy);
    if (name) {
      if (MISSING.has(name)) fail(`This small Python does not have ${name}.`);
      add(WORDS.has(name) ? 'word' : 'name', name);
      continue;
    }
    if (LOOKALIKE[c]) fail(`The sign ${c} only works in a comment. Write ${LOOKALIKE[c]} instead.`);
    const op = OPS.find((o) => source.startsWith(o, i));
    if (!op) fail(`The sign ${c} only works in a comment.`);
    if (op === '^') fail('To raise to a power, write ** instead of ^.');
    if (op === '{') fail('This small Python has no dictionaries or sets.');
    if ('@&|~;!'.includes(op) || op === '->' || op === ':=')
      fail(op === ';' ? 'Put each step on its own line.' : `This small Python does not have ${op}`);
    if ('(['.includes(op)) depth++;
    if (')]'.includes(op)) {
      depth--;
      if (depth < 0) fail(`There is a ${op} here with no opening one.`);
    }
    i += op.length;
    add('op', op);
  }
  if (depth > 0) fail('A bracket was opened and never closed.');
  if (!fresh) add('line');
  while (levels.length > 1) {
    levels.pop();
    add('out');
  }
  add('end');
  return out;
}

/* ---------- Values ---------- */
const tuple = (items) => Object.assign(items, { fixed: true }),
  isNumber = (v) => typeof v === 'number' || typeof v === 'boolean',
  isList = Array.isArray;
class Range {
  constructor(from, to, by) {
    Object.assign(this, { from, to, by });
    this.length = Math.max(0, Math.ceil((to - from) / by));
  }
  at(i) {
    return this.from + i * this.by;
  }
}
class Def {
  constructor(name, least, most, call) {
    Object.assign(this, { name, least, most, call });
  }
}
const truth = (v) => (isList(v) || v instanceof Range ? v.length > 0 : Boolean(v)),
  kind = (v) =>
    v === null
      ? 'None'
      : isNumber(v)
        ? 'a number'
        : typeof v === 'string'
          ? 'text'
          : v instanceof Def
            ? 'a function'
            : v === MATH
              ? 'a module'
              : 'a list';
const same = (a, b) =>
  isList(a) && isList(b)
    ? a.length === b.length && a.every((v, i) => same(v, b[i]))
    : isNumber(a) && isNumber(b)
      ? Number(a) === Number(b)
      : a === b;
/** A value the way Python prints it. */
export function show(v, inside = false) {
  if (v === null || v === undefined) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (v === Infinity) return 'inf';
  if (v === -Infinity) return '-inf';
  if (Number.isNaN(v)) return 'nan';
  if (typeof v === 'number') return Object.is(v, -0) ? '0' : String(v);
  if (typeof v === 'string') return inside ? `'${v}'` : v;
  if (isList(v)) {
    const s = v.map((x) => show(x, true)).join(', ');
    return v.fixed ? `(${s}${v.length === 1 ? ',' : ''})` : `[${s}]`;
  }
  if (v instanceof Range) return `range(${v.from}, ${v.to})`;
  return v instanceof Def ? `<function ${v.name}>` : '<module math>';
}
function format(v, spec, fail) {
  if (!spec) return show(v);
  const m = /^([<>]?)(\d*)(,?)(?:\.(\d+))?([fegd%]?)$/.exec(spec);
  if (!m) fail(`I don't know the format :${spec}. Try :.1f for one decimal.`);
  const [, side, wide, comma, digits, type] = m;
  let s;
  if (typeof v === 'string') s = v;
  else {
    if (!isNumber(v)) fail(`:${spec} needs a number, and got ${kind(v)}.`);
    const n = Number(v),
      d = digits === undefined ? null : Math.min(20, Number(digits));
    s =
      type === '%'
        ? `${(n * 100).toFixed(d ?? 6)}%`
        : type === 'e'
          ? n.toExponential(d ?? 6)
          : type === 'f'
            ? n.toFixed(d ?? 6)
            : d !== null
              ? String(Number(n.toPrecision(Math.max(1, d))))
              : show(n);
    if (comma) s = s.replace(/^-?\d+/, (x) => x.replace(/\B(?=(\d{3})+$)/g, ','));
  }
  return side === '<' || (!side && typeof v === 'string') ? s.padEnd(Number(wide)) : s.padStart(Number(wide));
}

/* ---------- What a program can use ---------- */
const def = (name, least, most, call) => [name, new Def(name, least, most, call)];
const number = (v, name, fail) => {
    if (!isNumber(v)) fail(`${name}() needs a number, and got ${kind(v)}.`);
    return Number(v);
  },
  sums = (name, f, ok, need) =>
    def(name, 1, 1, ([v], fail) => {
      const n = number(v, name, fail);
      if (ok && !ok(n)) fail(`${name}() needs a number ${need}, and got ${show(n)}.`);
      const r = f(n);
      if (!Number.isFinite(r) && Number.isFinite(n)) fail(`${name}(${show(n)}) is too big to write down.`);
      return r;
    });
const MATH = new Map([
  ['pi', Math.PI],
  ['e', Math.E],
  ['tau', Math.PI * 2],
  ['inf', Infinity],
  ...['sin', 'cos', 'tan', 'atan', 'exp', 'floor', 'ceil', 'sinh', 'cosh', 'tanh'].map((n) => sums(n, Math[n])),
  sums('fabs', Math.abs),
  sums('sqrt', Math.sqrt, (n) => n >= 0, 'that is 0 or more'),
  sums('asin', Math.asin, (n) => Math.abs(n) <= 1, 'between -1 and 1'),
  sums('acos', Math.acos, (n) => Math.abs(n) <= 1, 'between -1 and 1'),
  sums('log10', Math.log10, (n) => n > 0, 'above 0'),
  sums('radians', (n) => (n * Math.PI) / 180),
  sums('degrees', (n) => (n * 180) / Math.PI),
  def('log', 1, 2, ([v, b], fail) => {
    const n = number(v, 'log', fail);
    if (n <= 0) fail(`log() needs a number above 0, and got ${show(n)}.`);
    return b === undefined ? Math.log(n) : Math.log(n) / Math.log(number(b, 'log', fail));
  }),
  def('atan2', 2, 2, ([y, x], fail) => Math.atan2(number(y, 'atan2', fail), number(x, 'atan2', fail))),
  def('hypot', 1, 9, (l, fail) => Math.hypot(...l.map((v) => number(v, 'hypot', fail)))),
  def('copysign', 2, 2, ([a, b], fail) => {
    const n = Math.abs(number(a, 'copysign', fail));
    return number(b, 'copysign', fail) < 0 ? -n : n;
  }),
]);
const each = (v, fail) =>
    isList(v)
      ? v
      : v instanceof Range
        ? Array.from({ length: Math.min(v.length, 1e6) }, (_, i) => v.at(i))
        : typeof v === 'string'
          ? [...v]
          : fail(`A list is needed here, and this is ${kind(v)}.`),
  most = (name, better) =>
    def(name, 1, 999, (l, fail) => {
      const all = l.length === 1 ? each(l[0], fail) : l;
      if (!all.length) fail(`${name}() got an empty list.`);
      return all.map((v) => number(v, name, fail)).reduce((a, b) => (better(b, a) ? b : a));
    });
/** Python rounds halves to the even number: round(2.5) is 2. */
const round = (n, d) => {
  const k = 10 ** d,
    x = n * k,
    low = Math.floor(x),
    half = x - low;
  return (Math.abs(half - 0.5) < 1e-9 ? low + (low % 2 ? 1 : 0) : Math.round(x)) / k;
};
const BASE = new Map([
  sums('abs', Math.abs),
  most('max', (a, b) => a > b),
  most('min', (a, b) => a < b),
  def('round', 1, 2, ([v, d], fail) =>
    round(number(v, 'round', fail), d === undefined || d === null ? 0 : number(d, 'round', fail)),
  ),
  def('sum', 1, 1, ([l], fail) => each(l, fail).reduce((a, v) => a + number(v, 'sum', fail), 0)),
  def('len', 1, 1, ([l], fail) =>
    typeof l === 'string' || isList(l) || l instanceof Range
      ? l.length
      : fail(`len() needs a list or text, and got ${kind(l)}.`),
  ),
  def('list', 0, 1, ([l], fail) => (l === undefined ? [] : [...each(l, fail)])),
  def('str', 1, 1, ([v]) => show(v)),
  def('int', 1, 1, ([v], fail) => {
    const n = Number(v);
    if (typeof v === 'string' ? !v.trim() || !Number.isFinite(n) : !isNumber(v) || !Number.isFinite(n))
      fail(`int() cannot read ${show(v, true)}.`);
    return Math.trunc(n);
  }),
  def('float', 1, 1, ([v], fail) => {
    const n = Number(v);
    if (typeof v === 'string' ? !v.trim() || Number.isNaN(n) : !isNumber(v))
      fail(`float() cannot read ${show(v, true)}.`);
    return n;
  }),
  def('range', 1, 3, (l, fail) => {
    const [a, b, c = 1] = l.map((v) => {
      const n = number(v, 'range', fail);
      if (!Number.isInteger(n))
        fail(`range() needs whole numbers, and got ${show(n)}. For smaller steps, use a while loop.`);
      return n;
    });
    if (!c) fail('range() cannot take steps of 0.');
    return b === undefined ? new Range(0, a, 1) : new Range(a, b, c);
  }),
]);

/** How many letters differ between two names, for "did you mean". */
function apart(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
const BREAK = Symbol('break'),
  NEXT = Symbol('continue');

/**
 * Runs a program. tools: { name: [fewest, most, function, text] } that the program may call, for example ball(x, y, z). They get numbers; `text` is the place of the one value that may be text.
 * Gives { printed, error: null or { line, message } }. A program that runs for too long is stopped.
 */
export function run(source, tools = {}, { steps: MOST = 3e6, lines: LINES = 200 } = {}) {
  const printed = [],
    state = { line: 1, steps: 0, deep: 0, loops: [] },
    fail = (message, line = state.line) => {
      throw new Trouble(message, line);
    };
  const count = () => {
    if (++state.steps > MOST)
      fail(
        state.loops.length
          ? 'This loop never ends. Check what makes it stop, and that it changes inside the loop.'
          : 'The program ran for too long, so it was stopped.',
        state.loops.at(-1) ?? state.line,
      );
  };
  const print = new Def('print', 0, 999, (l, _, named) => {
    if (printed.length < LINES)
      printed.push(l.map((v) => show(v)).join(named?.has('sep') ? show(named.get('sep')) : ' '));
    else if (printed.length === LINES) printed.push('… and more.');
    return null;
  });
  print.named = ['sep', 'end'];
  const world = { vars: new Map(), up: null },
    given = new Map([
      ...BASE,
      ['print', print],
      ...Object.entries(tools).map(([name, [least, most, call, text]]) =>
        def(name, least, most, (l) => {
          call(
            ...l.map((v, i) => {
              if (i === text) return show(v);
              const n = number(v, name, fail);
              if (!Number.isFinite(n))
                fail(
                  `${name}() got ${show(n)} as number ${i + 1}. Something grew without end. A smaller dt often helps.`,
                );
              return n;
            }),
          );
          return null;
        }),
      ),
    ]);
  let T,
    at = 0,
    scope = null; // scope: the function being read, or null outside one
  const peek = () => T[at],
    next = () => T[at++],
    is = (...v) => (peek().kind === 'op' || peek().kind === 'word') && v.includes(peek().value),
    take = (...v) => (is(...v) ? next() : null),
    label = (t) =>
      ({
        line: 'the end of the line',
        end: 'the end of the program',
        in: 'a line that is further in',
        out: 'the end of the block',
        text: 'a text',
        format: 'a text',
      })[t.kind] ?? String(t.value),
    need = (v, why) => take(v) ?? fail(why ?? `I expected ${v} here, and found ${label(peek())}.`, peek().line);

  /* Sums. Each reader gives a function that works out the value when the program runs. */
  const math = (sign, a, b) => {
    if (isNumber(a) && isNumber(b)) {
      const x = Number(a),
        y = Number(b);
      if (sign === '+') return x + y;
      if (sign === '-') return x - y;
      if (sign === '*') return x * y;
      if (sign === '**') {
        if (x === 0 && y < 0) fail('This divides by zero.');
        const r = x ** y;
        if (Number.isNaN(r) && !Number.isNaN(x) && !Number.isNaN(y))
          fail('A number below zero cannot be raised to a fraction here.');
        if (!Number.isFinite(r) && Number.isFinite(x)) fail('This number is too big to write down.');
        return r;
      }
      if (!y) fail('This divides by zero.');
      return sign === '/' ? x / y : sign === '//' ? Math.floor(x / y) : x - y * Math.floor(x / y);
    }
    if (sign === '+' && typeof a === 'string' && typeof b === 'string') return a + b;
    if (sign === '+' && isList(a) && isList(b)) return a.concat(b);
    if (sign === '*' && isNumber(b) && (typeof a === 'string' || isList(a)) && a.length * b < 1e6)
      return typeof a === 'string' ? a.repeat(Math.max(0, b)) : Array.from({ length: Math.max(0, b) }, () => a).flat();
    return fail(
      sign === '+' && (typeof a === 'string' || typeof b === 'string')
        ? `${kind(a)[0].toUpperCase()}${kind(a).slice(1)} and ${kind(b)} cannot be added. In print, put a comma between them.`
        : `${sign} does not work with ${kind(a)} and ${kind(b)}.`,
    );
  };
  const compare = {
    '<': (a, b) => a < b,
    '>': (a, b) => a > b,
    '<=': (a, b) => a <= b,
    '>=': (a, b) => a >= b,
    '==': same,
    '!=': (a, b) => !same(a, b),
    is: (a, b) => a === b,
    'is not': (a, b) => a !== b,
    in: (a, b) => (typeof b === 'string' ? b.includes(a) : each(b, fail).some((v) => same(v, a))),
    'not in': (a, b) => !each(b, fail).some((v) => same(v, a)),
  };
  const value = () => {
    const a = either();
    if (!take('if')) return a;
    const ask = either();
    need('else', 'A one-line if needs an else: a if test else b.');
    const b = value();
    return (e) => (truth(ask(e)) ? a(e) : b(e));
  };
  const either = () => {
    let a = both();
    while (take('or')) {
      const x = a,
        y = both();
      a = (e) => {
        const v = x(e);
        return truth(v) ? v : y(e);
      };
    }
    return a;
  };
  const both = () => {
    let a = no();
    while (take('and')) {
      const x = a,
        y = no();
      a = (e) => {
        const v = x(e);
        return truth(v) ? y(e) : v;
      };
    }
    return a;
  };
  const no = () => {
    if (!take('not')) return order();
    const a = no();
    return (e) => !truth(a(e));
  };
  const order = () => {
    const first = plus(),
      rest = [];
    while (is('<', '>', '<=', '>=', '==', '!=', 'in', 'is') || (is('not') && T[at + 1].value === 'in')) {
      let sign = next().value;
      if (sign === 'not') {
        next();
        sign = 'not in';
      } else if (sign === 'is' && take('not')) sign = 'is not';
      rest.push([sign, plus()]);
    }
    if (!rest.length) return first;
    return (e) => {
      let a = first(e);
      for (const [sign, f] of rest) {
        const b = f(e);
        if ('<>='.includes(sign[0]) && sign !== '==' && (isNumber(a) !== isNumber(b) || a === null || b === null))
          fail(`${sign} cannot compare ${kind(a)} with ${kind(b)}.`);
        if (!compare[sign](a, b)) return false;
        a = b;
      }
      return true;
    };
  };
  const chain = (signs, below) => () => {
    let a = below();
    while (is(...signs)) {
      const { value: sign, line } = next(),
        x = a,
        y = below();
      a = (e) => {
        const p = x(e),
          q = y(e);
        if (typeof p !== 'number' || typeof q !== 'number' || sign.length > 1 || !'+-*'.includes(sign)) {
          state.line = line;
          return math(sign, p, q);
        }
        return sign === '+' ? p + q : sign === '-' ? p - q : p * q;
      };
    }
    return a;
  };
  const minus = () => {
    if (take('+')) return minus();
    if (!take('-')) return power();
    const a = minus();
    return (e) => {
      const v = a(e);
      return isNumber(v) ? -v : fail(`- does not work with ${kind(v)}.`);
    };
  };
  const times = chain(['*', '/', '//', '%'], () => minus()),
    plus = chain(['+', '-'], times);
  const power = () => {
    const a = after();
    if (!take('**')) return a;
    const b = minus();
    return (e) => math('**', a(e), b(e));
  };
  /** A value with what follows it: a call, an item of a list, or a part of math. */
  function after() {
    let a = single();
    for (;;) {
      const { line } = peek();
      if (take('(')) {
        const list = [],
          named = [];
        while (!is(')')) {
          if (peek().kind === 'name' && T[at + 1].value === '=' && T[at + 1].kind === 'op') {
            const n = next().value;
            next();
            named.push([n, value()]);
          } else {
            if (named.length) fail('Values with a name come last.', line);
            list.push(value());
          }
          if (!take(',')) break;
        }
        need(')', 'This call has no closing bracket, or a comma is missing.');
        const f = a;
        a = (e) => {
          const d = f(e);
          state.line = line;
          if (!(d instanceof Def))
            fail(
              `${f.called ?? 'This'} is ${kind(d)}, so it cannot be called with brackets.${isNumber(d) ? ' To multiply, write *.' : ''}`,
            );
          const l = list.map((g) => g(e)),
            extra = named.length ? new Map(named.map(([n, g]) => [n, g(e)])) : null;
          if (extra)
            for (const n of extra.keys()) if (!d.named?.includes(n)) fail(`${d.name}() has nothing called ${n}.`);
          state.line = line;
          const got = l.length + (d.own && extra ? extra.size : 0);
          if (got < d.least || l.length > d.most)
            fail(
              `${d.name}() takes ${d.least === d.most ? d.least : d.most > 99 ? `${d.least} or more` : `${d.least} to ${d.most}`} ${d.most === 1 ? 'value' : 'values'}, and got ${got}.`,
            );
          count();
          return d.call(l, fail, extra);
        };
      } else if (take('[')) {
        const f = a,
          key = value();
        if (is(':')) fail('This small Python cannot cut lists with [a:b].');
        need(']');
        const spot = (e) => {
          const l = f(e);
          let i = key(e);
          state.line = line;
          if (!isList(l) && typeof l !== 'string' && !(l instanceof Range))
            fail(`${kind(l)[0].toUpperCase()}${kind(l).slice(1)} has no items to pick with [ ].`);
          if (!Number.isInteger(i)) fail('The place in a list has to be a whole number.');
          if (i < 0) i += l.length;
          if (i < 0 || i >= l.length)
            fail(`This list has ${l.length} items, so there is none at that place. The first one is number 0.`);
          return [l, i];
        };
        a = (e) => {
          const [l, i] = spot(e);
          return l instanceof Range ? l.at(i) : l[i];
        };
        a.put = (e, v) => {
          const [l, i] = spot(e);
          if (!isList(l) || l.fixed) fail('Only the items of a list can be changed.');
          l[i] = v;
        };
      } else if (take('.')) {
        const f = a,
          { value: name } = next();
        a = (e) => {
          const v = f(e);
          state.line = line;
          if (v === MATH) return MATH.get(name) ?? fail(`math has nothing called ${name}.`);
          if (isList(v) && !v.fixed && name === 'append')
            return new Def('append', 1, 1, ([x]) => {
              if (v.length > 2e5) fail('This list got too long.');
              v.push(x);
              return null;
            });
          if (isList(v) && !v.fixed && name === 'pop')
            return new Def('pop', 0, 0, () => (v.length ? v.pop() : fail('This list is empty.')));
          return fail(`This small Python does not know .${name}`);
        };
        a.called = `.${name}`;
      } else return a;
    }
  }
  function single() {
    const t = next();
    if (t.kind === 'number') return () => t.value;
    if (t.kind === 'text') {
      let s = t.value;
      while (peek().kind === 'text') s += next().value;
      return () => s;
    }
    if (t.kind === 'format') return pieces(t);
    if (t.kind === 'name') {
      const f = look(t.value, t.line, scope);
      f.called = f.name_ = t.value;
      return f;
    }
    if (t.kind === 'word' && ['True', 'False', 'None'].includes(t.value)) {
      const v = { True: true, False: false, None: null }[t.value];
      return () => v;
    }
    if (t.kind === 'op' && t.value === '(') {
      if (take(')')) return () => tuple([]);
      const f = many(')');
      need(')', 'A bracket was opened and not closed.');
      return f;
    }
    if (t.kind === 'op' && t.value === '[') {
      const items = [];
      while (!is(']')) {
        items.push(value());
        if (is('for')) fail('This small Python has no list comprehensions. Use a for loop with append.');
        if (!take(',')) break;
      }
      need(']', 'This list has no closing bracket, or a comma is missing.');
      return (e) => items.map((f) => f(e));
    }
    return fail(
      t.kind === 'line' || t.kind === 'end'
        ? 'Something is missing at the end of this line.'
        : `I did not expect ${label(t)} here.`,
      t.line,
    );
  }
  /** One value, or several with commas between them. */
  function many(...stops) {
    const first = value();
    if (!is(',')) return first;
    const items = [first];
    while (take(',')) {
      if (is(...stops, '=') || peek().kind === 'line') break;
      items.push(value());
    }
    const f = (e) => tuple(items.map((g) => g(e)));
    f.items = items;
    return f;
  }
  function look(name, line, own) {
    return (e) => {
      if (own && own.sets.has(name) && !own.shared.has(name)) {
        const v = e.vars.get(name);
        return v !== undefined
          ? v
          : fail(
              `${name} is used in this function before it has a value.${world.vars.has(name) ? ` To change the ${name} outside, write global ${name} first.` : ''}`,
              line,
            );
      }
      for (let s = e; s; s = s.up) {
        const v = s.vars.get(name);
        if (v !== undefined) return v;
      }
      const g = given.get(name);
      if (g !== undefined) return g;
      if (MATH.has(name))
        return fail(`${name} comes from the math module. Add this line at the top: from math import *`, line);
      const known = [...world.vars.keys(), ...e.vars.keys(), ...given.keys()],
        low = name.toLowerCase(),
        near = known.map((k) => [k.toLowerCase() === low ? 0 : apart(k, name), k]).sort((a, b) => a[0] - b[0])[0];
      return fail(
        `There is no ${name} here.${near && near[0] <= (name.length > 5 ? 2 : name.length > 2 ? 1 : 0) ? ` Did you mean ${near[1]}?` : ' Give it a value first.'}`,
        line,
      );
    };
  }
  /** Text with values in it: f"{v:.1f} m/s". */
  function pieces(t) {
    const parts = [];
    let s = t.value,
      i = 0,
      plain = '';
    while (i < s.length) {
      if ((s[i] === '{' || s[i] === '}') && s[i + 1] === s[i]) {
        plain += s[i];
        i += 2;
        continue;
      }
      if (s[i] === '}') fail('There is a } here with no opening one.', t.line);
      if (s[i] !== '{') {
        plain += s[i++];
        continue;
      }
      let depth = 1,
        j = i + 1,
        colon = -1;
      for (; j < s.length && depth; j++) {
        if ('{(['.includes(s[j])) depth++;
        else if ('})]'.includes(s[j])) depth--;
        else if (s[j] === ':' && depth === 1 && colon < 0) colon = j;
      }
      if (depth) fail('This { is never closed.', t.line);
      const end = j - 1,
        inner = s.slice(i + 1, colon < 0 ? end : colon),
        spec = colon < 0 ? '' : s.slice(colon + 1, end);
      if (!inner.trim()) fail('There is nothing between these { }.', t.line);
      const keep = [T, at];
      T = read(inner.trim(), t.line);
      at = 0;
      const f = value();
      if (peek().kind !== 'line') fail(`I cannot read {${inner}}.`, t.line);
      [T, at] = keep;
      if (plain) parts.push(plain);
      plain = '';
      parts.push([f, spec]);
      i = j;
    }
    if (plain) parts.push(plain);
    return (e) => parts.map((p) => (typeof p === 'string' ? p : format(p[0](e), p[1], fail))).join('');
  }

  /* Steps. Each reader gives a function that does the step. */
  const target = (f, line) => {
    if (f.items) {
      const l = f.items.map((x) => target(x, line));
      return (e, v) => {
        const all = each(v, () => fail(`There are ${l.length} names on the left and one value on the right.`, line));
        if (all.length !== l.length)
          fail(`There are ${l.length} names on the left and ${all.length} values on the right.`, line);
        l.forEach((put, i) => put(e, all[i]));
      };
    }
    if (f.put) return f.put;
    const name = f.name_;
    if (!name) fail('The left side of = has to be a name.', line);
    if (scope) {
      const own = scope;
      own.sets.add(name);
      return (e, v) => {
        (own.shared.has(name) ? world : e).vars.set(name, v);
      };
    }
    return (e, v) => {
      e.vars.set(name, v);
    };
  };
  function simple() {
    const { line, kind: k, value: v } = peek();
    if (k === 'word' || k === 'name') {
      if (take('pass')) return () => {};
      if (take('break', 'continue')) {
        if (!loops) fail(`${v} only works inside a loop.`, line);
        return () => (v === 'break' ? BREAK : NEXT);
      }
      if (take('return')) {
        if (!scope) fail('return only works inside a function.', line);
        if (peek().kind === 'line') return () => ({ back: null });
        const f = many();
        return (e) => ({ back: f(e) });
      }
      if (take('global')) {
        do {
          const n = next();
          if (!scope) fail('global only works inside a function.', line);
          scope.shared.add(n.value);
        } while (take(','));
        return () => {};
      }
      if (take('from', 'import')) {
        const lib = next().value;
        if (lib !== 'math') fail(`This small Python only has the math module, not ${lib}.`, line);
        if (v === 'import')
          return () => {
            world.vars.set('math', MATH);
          };
        need('import');
        if (take('*'))
          return () => {
            for (const [n, x] of MATH) world.vars.set(n, x);
          };
        const names = [];
        do {
          const n = next().value;
          if (!MATH.has(n)) fail(`math has nothing called ${n}.`, line);
          names.push(n);
        } while (take(','));
        return () => {
          for (const n of names) world.vars.set(n, MATH.get(n));
        };
      }
    }
    const f = many('+=', '-=', '*=', '/=', '//=', '%=', '**=');
    if (is('+=', '-=', '*=', '/=', '//=', '%=', '**=')) {
      const sign = next().value.slice(0, -1);
      if (f.items) fail(`${sign}= works on one name at a time.`, line);
      const put = target(f, line),
        g = many();
      return (e) => {
        const a = f(e),
          b = g(e);
        state.line = line;
        put(e, math(sign, a, b));
      };
    }
    if (!is('='))
      return (e) => {
        f(e);
      };
    const list = [f];
    while (take('=')) list.push(many());
    const g = list.pop(),
      puts = list.map((x) => target(x, line));
    return (e) => {
      const v = g(e);
      state.line = line;
      for (const put of puts) put(e, v);
    };
  }
  let loops = 0;
  const block = (what) => {
    need(':', `${what} needs a : at the end of the line.`);
    if (peek().kind !== 'line') {
      const s = simple();
      return ending(s);
    }
    next();
    if (peek().kind !== 'in') fail(`The lines under ${what} have to start further in. Press Tab.`, peek().line);
    next();
    const list = [];
    while (peek().kind !== 'out' && peek().kind !== 'end') list.push(statement());
    if (peek().kind === 'out') next();
    return (e) => {
      for (const s of list) {
        const r = s(e);
        if (r !== undefined) return r;
      }
    };
  };
  const ending = (s) => {
    if (peek().kind !== 'line') {
      const t = peek();
      fail(
        t.kind === 'op' && t.value === ':'
          ? 'There is a : here that does not belong.'
          : `I did not expect ${label(t)} here. Is something missing before it?`,
        t.line,
      );
    }
    next();
    return s;
  };
  function statement() {
    const { line, kind: k, value: v } = peek(),
      timed = (f) => (e) => {
        state.line = line;
        count();
        return f(e);
      };
    if (k === 'in') fail('This line starts further in than it should.', line);
    if (
      k === 'name' &&
      ['For', 'While', 'If', 'Def', 'Else', 'Elif', 'Return', 'Print', 'elseif', 'elsif'].includes(v) &&
      T[at + 1].value !== '='
    )
      fail(`Python writes this as ${v === 'elseif' || v === 'elsif' ? 'elif' : v.toLowerCase()}.`, line);
    if (take('if')) {
      const ways = [[value(), block('if')]];
      let last = null;
      while (take('elif')) ways.push([value(), block('elif')]);
      if (take('else')) last = block('else');
      return timed((e) => {
        for (const [ask, go] of ways) if (truth(ask(e))) return go(e);
        return last?.(e);
      });
    }
    if (is('elif', 'else')) fail(`This ${v} has no if above it.`, line);
    if (take('while')) {
      const ask = value();
      loops++;
      const go = block('while');
      loops--;
      return timed((e) => {
        state.loops.push(line);
        while (truth(ask(e))) {
          count();
          const r = go(e);
          if (r === BREAK) break;
          if (r !== undefined && r !== NEXT) {
            state.loops.pop();
            return r;
          }
          state.line = line;
        }
        state.loops.pop();
      });
    }
    if (take('for')) {
      const names = [next()];
      while (take(',')) names.push(next());
      for (const n of names) if (n.kind !== 'name') fail('for needs a name: for i in range(10):', line);
      need('in', 'for needs in: for i in range(10):');
      const list = many(':'),
        items = names.map((n) => Object.assign(() => {}, { name_: n.value })),
        put = target(items.length > 1 ? Object.assign(() => {}, { items }) : items[0], line);
      loops++;
      const go = block('for');
      loops--;
      return timed((e) => {
        const all = list(e);
        if (!(all instanceof Range) && !isList(all) && typeof all !== 'string')
          fail(
            `for needs a list or range(), and this is ${kind(all)}.${isNumber(all) ? ` Try range(${show(all)}).` : ''}`,
            line,
          );
        state.loops.push(line);
        for (let i = 0; i < all.length; i++) {
          count();
          put(e, all instanceof Range ? all.at(i) : all[i]);
          const r = go(e);
          if (r === BREAK) break;
          if (r !== undefined && r !== NEXT) {
            state.loops.pop();
            return r;
          }
        }
        state.loops.pop();
      });
    }
    if (take('def')) {
      const name = next();
      if (name.kind !== 'name') fail('def needs a name: def push(v):', line);
      const put = target(
          Object.assign(() => {}, { name_: name.value }),
          line,
        ),
        outer = scope,
        keep = loops;
      need('(', 'A function needs brackets after its name.');
      const own = { sets: new Set(), shared: new Set() },
        params = [],
        spare = [];
      while (!is(')')) {
        const p = next();
        if (p.kind !== 'name') fail(`I did not expect ${label(p)} between these brackets.`, p.line);
        params.push(p.value);
        own.sets.add(p.value);
        if (take('=')) spare.push(value());
        else if (spare.length) fail('Values that can be left out come last.', line);
        if (!take(',')) break;
      }
      need(')');
      scope = own;
      loops = 0;
      const go = block('def');
      scope = outer;
      loops = keep;
      return timed((e) => {
        const extras = spare.map((f) => f(e)),
          d = new Def(name.value, params.length - extras.length, params.length, (l, _, named) => {
            if (++state.deep > 150) fail(`${name.value}() keeps calling itself.`, line);
            const vars = new Map(
              params.map((p, i) => [p, i < l.length ? l[i] : extras[i - params.length + extras.length]]),
            );
            if (named) for (const [n, v] of named) vars.set(n, v);
            for (const p of params) if (vars.get(p) === undefined) fail(`${name.value}() needs a value for ${p}.`);
            const home = state.line,
              r = go({ vars, up: e });
            state.deep--;
            state.line = home;
            return r?.back ?? null;
          });
        d.named = params;
        d.own = true;
        put(e, d);
      });
    }
    return timed(ending(simple()));
  }
  try {
    T = read(source.replace(/\r\n?/g, '\n').replaceAll('\u00a0', ' '));
    const program = [];
    while (peek().kind !== 'end') program.push(statement());
    for (const s of program) s(world);
    return { printed, error: null, steps: state.steps };
  } catch (e) {
    if (e instanceof Trouble) return { printed, error: { line: e.line, message: e.message }, steps: state.steps };
    if (e instanceof RangeError)
      return {
        printed,
        error: { line: state.line, message: 'This got too deep to work out. Split it into smaller steps.' },
        steps: state.steps,
      };
    throw e;
  }
}
