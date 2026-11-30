/*
 * Scramble.io - backend engine (no UI, no dependencies, offline, ~6 KB).
 * Works in browser (<script src="scramble.js">) and Node (require).
 *
 * Usage:
 *   const g = new Scramble({ mode: 'levels', level: 1 });   // or { mode: 'random', interval: 0 }
 *   g.target                -> letters the player must produce (e.g. "cathouse")
 *   const r = g.press('p')  -> { out:'q', ok:true, pos, left, mistakes, lives, status }
 *   g.peek('p')             -> what 'p' would produce right now (no state change)
 *   g.hint('p')             -> same as peek but costs lives + score
 *   g.next()                -> advance to the next level / round after a win
 */
(function (root) {
  'use strict';

  const m = n => ((n % 26) + 26) % 26;
  const idx = c => c.charCodeAt(0) - 97;
  const L = i => String.fromCharCode(97 + m(i));

  // Seeded PRNG (mulberry32) so a level's scramble is the same on every retry.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Random permutation of 0..25 with no key mapping to itself.
  function perm(r) {
    let p;
    do {
      p = [...Array(26).keys()];
      for (let i = 25; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [p[i], p[j]] = [p[j], p[i]];
      }
    } while (p.some((v, i) => v === i));
    return p;
  }

  // Lazily generated list of permutations: get(k) is the k-th reshuffle.
  function permStream(r) {
    const ps = [];
    return k => { while (ps.length <= k) ps.push(perm(r)); return ps[k]; };
  }

  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
  function rowShift(i, d) {
    const row = ROWS.find(r => r.includes(L(i)));
    return idx(row[(row.indexOf(L(i)) + d + row.length) % row.length]);
  }
  function cycle(set, i, d) {            // move within a set of letters
    const p = set.indexOf(L(i));
    return p < 0 ? i : idx(set[(p + d) % set.length]);
  }
  const VOW = 'aeiou', CON = 'bcdfghjklmnpqrstvwxyz';

  // Each level: factory(rng) -> fn(i, s) giving the output letter index.
  // i = input letter 0..25. s = { n: presses so far, prev: last input, out: last output }.
  // Every mapping is a bijection per state, so every letter stays reachable.
  const LEVELS = [
    /* 1  */ () => i => i + 1,
    /* 2  */ () => i => i + 2,
    /* 3  */ () => i => i - 1,
    /* 4  */ () => i => i + 3,
    /* 5  */ () => i => i + 7,
    /* 6  */ () => i => 25 - i,
    /* 7  */ () => i => i ^ 1,
    /* 8  */ () => i => rowShift(i, 1),
    /* 9  */ () => i => rowShift(i, -1),
    /* 10 */ () => i => (VOW.includes(L(i)) ? cycle(VOW, i, 1) : cycle(CON, i, 1)),
    /* 11 */ () => i => i * 3,
    /* 12 */ () => i => 28 - i,
    /* 13 */ () => i => (i % 2 ? i - 1 : i + 3),
    /* 14 */ () => i => i * 5 + 7,
    /* 15 */ r => { const p = perm(r); return i => p[i]; },
    /* 16 */ () => (i, s) => i + s.n,
    /* 17 */ () => (i, s) => i + s.prev,
    /* 18 */ () => (i, s) => i + 1 + (s.n % 3),
    /* 19 */ () => (i, s) => i + s.n * 2,
    /* 20 */ () => (i, s) => (s.n % 2 ? 25 - i : i * 5 + 7),
    /* 21 */ () => (i, s) => i + s.out,
    /* 22 */ r => { const p = perm(r); return (i, s) => p[i] + Math.floor(s.n / 5); },
    /* 23 */ () => (i, s) => rowShift(i, Math.floor(s.n / 4) % 2 ? -1 : 1),
    /* 24 */ r => { const p = perm(r); return (i, s) => p[(i + s.n) % 26]; },
    /* 25 */ r => { const g = permStream(r); return (i, s) => g(Math.floor(s.n / 8))[i]; },
  ];

  const WORDS = ('cat dog sun map pen cup bag key box fan ice jam kid log net owl pig rug toy van ' +
    'apple brick chair dance eagle flame grape house jelly knife lemon mouse night ocean piano queen ' +
    'river storm tiger uncle viper water yacht zebra bridge castle dragon forest garden hammer island ' +
    'jungle kitten ladder marble nectar orange pencil rocket silver thunder window wizard').split(' ');

  function Scramble(o) {
    o = o || {};
    this.mode = o.mode === 'random' ? 'random' : 'levels';
    this.level = Math.max(1, Math.min(o.level || 1, LEVELS.length));
    this.round = 1;
    this.interval = o.interval | 0;          // random mode: reshuffle every N presses (0 = never)
    this.seed = o.seed;
    this.total = 0;                          // accumulated score
    this._start();
  }

  Scramble.LEVEL_COUNT = LEVELS.length;
  const P = Scramble.prototype;

  P._start = function () {
    const lv = this.mode === 'levels' ? this.level : this.round;
    const seed = this.seed != null ? this.seed + lv
      : this.mode === 'levels' ? lv * 7919 + 1337     // fixed per level -> learnable on retry
      : (Math.random() * 4294967296) >>> 0;
    const r = rng(seed);
    if (this.mode === 'levels') {
      this._fn = LEVELS[this.level - 1](r);
    } else {
      const g = permStream(r), iv = this.interval;
      this._fn = (i, s) => g(iv ? Math.floor(s.n / iv) : 0)[i];
    }
    // target: concatenated words, no spaces (alphabet keys only)
    const goal = 3 + lv;
    let t = '';
    while (t.length < goal) t += WORDS[Math.floor(Math.random() * WORDS.length)];
    this.target = t;
    this.pos = 0;
    this.mistakes = 0;
    this.hints = 0;
    this.lives = this.target.length + 10;
    this.status = 'playing';                 // playing | won | lost
    this.score = 0;
    this._s = { n: 0, prev: 3, out: 1 };
    this._t0 = Date.now();
  };

  P.peek = function (ch) {
    if (!/^[a-z]$/i.test(ch)) return null;
    return L(this._fn(idx(ch.toLowerCase()), this._s));
  };

  P.hint = function (ch) {
    if (this.status !== 'playing') return null;
    const out = this.peek(ch);
    if (out === null) return null;
    this.hints++;
    this.lives -= 3;
    if (this.lives <= 0) { this.lives = 0; this.status = 'lost'; }
    return { in: ch.toLowerCase(), out, lives: this.lives, status: this.status };
  };

  P.press = function (ch) {
    if (this.status !== 'playing' || typeof ch !== 'string' || !/^[a-z]$/i.test(ch)) {
      return { ignored: true, status: this.status };
    }
    const i = idx(ch.toLowerCase());
    const o = m(this._fn(i, this._s));
    const s = this._s;
    s.n++; s.prev = i; s.out = o;

    const ok = L(o) === this.target[this.pos];
    if (ok) this.pos++; else { this.mistakes++; this.lives--; }

    if (this.pos === this.target.length) {
      this.status = 'won';
      const sec = Math.floor((Date.now() - this._t0) / 1000);
      const lv = this.mode === 'levels' ? this.level : this.round;
      this.score = Math.max(10, 100 + lv * 20 - this.mistakes * 5 - this.hints * 15 - sec);
      this.total += this.score;
    } else if (this.lives <= 0) {
      this.status = 'lost';
    }
    const out = ch === ch.toUpperCase() ? L(o).toUpperCase() : L(o);   // keep input case
    return {
      out, ok, pos: this.pos, left: this.target.length - this.pos,
      mistakes: this.mistakes, lives: this.lives, status: this.status, score: this.score,
    };
  };

  // After a win: next level (levels mode) or next round (random mode).
  P.next = function () {
    if (this.status !== 'won') return false;
    if (this.mode === 'levels') {
      if (this.level >= LEVELS.length) return 'complete';
      this.level++;
    } else this.round++;
    this._start();
    return true;
  };

  P.retry = function () { this._start(); };  // same scramble (levels mode), new target

  P.state = function () {
    return {
      mode: this.mode, level: this.level, round: this.round, target: this.target,
      pos: this.pos, mistakes: this.mistakes, lives: this.lives,
      status: this.status, total: this.total,
    };
  };

  // Optional offline progress save (localStorage if available, else caller stores the object).
  Scramble.save = function (data) {
    try { root.localStorage.setItem('scramble.io', JSON.stringify(data)); } catch (e) {}
    return data;
  };
  Scramble.load = function () {
    try { return JSON.parse(root.localStorage.getItem('scramble.io')) || {}; } catch (e) { return {}; }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Scramble;
  else root.Scramble = Scramble;
})(typeof globalThis !== 'undefined' ? globalThis : this);
