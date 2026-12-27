// The lettering under the hero robot, on a loop: RK Studio, the name, then the monogram, all in the
// same spot. One set of dots makes all three, and two moves take turns between them: a wide ribbon
// that swirls across the page, and a rolling sea the next word rises out of. The small line above is
// typed out behind a text cursor and backspaced away. Everything follows one clock, which stops while
// the hero is out of view.

const INK = [11, 7, 18], VIOLET = [176, 38, 255];
const SHADES = Array.from({ length: 8 }, (_, i) => `rgb(${INK.map((c, k) => Math.round(c + (VIOLET[k] - c) * (i / 7))).join()})`);
const CELL = 0.1;             // the dot font (Doto) is drawn on a grid of a tenth of its size
const CAPS = 7;               // its capitals are this many dots tall
const DOT = 0.41;             // half a dot, in grid cells: the font's own (weight 800)
const GAP = 4;                // cells between two words
const LEADING = 10;           // cells from one line to the next
const FINE = 2;               // the monogram is drawn this much finer than the words
const SPLIT = 7;              // each dot breaks into at least this many on the move
const MOVE = 3.2;             // from one word to the next (s)
const LAG = 0.12;             // the right end sets off this much later than the left (share of the move)
const STRAGGLE = 0.05;        // and any one dot up to this much later than its neighbours
const LOOSE = 0.3;            // the share of dots that stray from the stream
const TURNS = 1.9;            // how many times the ribbon winds around on its way across
const BEAT = 2.1;             // how often the line at the bottom changes (s)
const TYPE = MOVE - 0.4;      // when the small line starts typing, as its word comes together (s)
const ERASE = 0.034;          // backspacing one of its letters (s)
const CARET = 0.53;           // the text cursor: this long on, this long off (s)
const HOLD = [2.4, 2.9, 2.3];   // RK Studio, the name, the monogram
const LOGO = { x: -1, w: 1000, h: 641 };   // the monogram's viewBox

type Spot = { x: number; y: number; r: number };          // where a dot rests and its size, in grid cells
type Dot = Spot;                                           // the same in px

export type LetteringOptions = {
  /** The two phrases, in order. */
  words: string[];
  /** Path data of the monogram. */
  logo: string[];
  /** Called at a steady beat while the loop runs, for the line at the bottom. */
  onBeat?: (count: number) => void;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
// read off a table: the moves ask for tens of thousands of these a frame
const SINE = Float32Array.from({ length: 4096 }, (_, i) => Math.sin((i / 4096) * 2 * Math.PI));
const wave = (turns: number) => SINE[(turns * 4096) & 4095];
/** A slowly changing push between -1 and 1, alike for neighbours: it is what makes the dots flow together. */
const current = (x: number, y: number, t: number) => 0.5 * wave(1.1 * x + 0.35 * y - 0.6 * t) + 0.3 * wave(2.6 * x - 0.7 * y + 0.9 * t + 0.3) + 0.2 * wave(4.9 * x + 1.1 * y - 1.3 * t + 0.7);
/** The same scattered numbers every time, from 0 to 1. */
const chance = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const middle = (spots: Spot[]) => {
  const xs = spots.map((s) => s.x), ys = spots.map((s) => s.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
};

/** The dots of a phrase, read off the dot font: one line, or one word per line. */
function spell(text: string, font: string, stacked: boolean) {
  const px = 8, c = document.createElement('canvas'), size = px / CELL, base = CAPS + 2;
  c.width = 8 * px; c.height = (base + 3) * px;
  const ink = c.getContext('2d', { willReadFrequently: true })!;
  const lines: Spot[][] = [];
  let line: Spot[] = [], pen = 0;
  text.split(' ').forEach((word, n) => {
    if (n && stacked) { lines.push(line); line = []; pen = 0; } else if (n) pen += GAP;
    for (const letter of word) {
      ink.font = `800 ${size}px ${font}`;
      ink.clearRect(0, 0, c.width, c.height);
      ink.fillText(letter, 0, base * px);
      const data = ink.getImageData(0, 0, c.width, c.height).data;
      for (let y = 0; y < base + 3; y++) for (let x = 0; x < 8; x++) {
        if (data[((y + 0.5) * px * c.width + (x + 0.5) * px) * 4 + 3] > 128) line.push({ x: pen + x, y: y - 2, r: DOT });
      }
      pen += Math.round(ink.measureText(letter).width / px);
    }
  });
  lines.push(line);
  return lines.flatMap((l, n) => { const m = middle(l).x; return l.map((s) => ({ ...s, x: s.x - m, y: s.y + n * LEADING })); });
}

/** The monogram in the same dots, `rows` tall; the ones on its edge are smaller, which keeps the slants clean. */
function monogram(paths: string[], rows: number) {
  const unit = LOGO.h / rows, cols = Math.ceil(LOGO.w / unit), px = 8;
  const c = document.createElement('canvas');
  c.width = cols * px; c.height = rows * px;
  const ink = c.getContext('2d', { willReadFrequently: true })!;
  ink.setTransform(px / unit, 0, 0, px / unit, (-LOGO.x * px) / unit, 0);
  ink.fill(new Path2D(paths.join(' ')));
  const data = ink.getImageData(0, 0, c.width, c.height).data, spots: Spot[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let sum = 0;
    for (let j = 0; j < px; j++) for (let k = 0; k < px; k++) sum += data[((y * px + j) * c.width + x * px + k) * 4 + 3];
    const cover = sum / (px * px * 255);
    if (cover > 0.35) spots.push({ x: x / FINE, y: y / FINE, r: (DOT / FINE) * Math.min(1, 0.35 + cover) });
  }
  return spots;
}

export function initLettering(host: HTMLElement, opts: LetteringOptions) {
  const canvas = host.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  const name = host.parentElement!.querySelector<HTMLElement>('h1')!;
  // the small lines, with the moment each letter is typed: a little uneven, like someone at a keyboard
  const greetings = [...host.querySelectorAll<HTMLElement>('[data-greeting]')].map((el) => {
    let at = 0;
    return { el, was: '', keys: [...el.textContent!.trim()].map((letter, k) => (at += 0.07 + 0.06 * ((k * 0.618034) % 1) + (letter === ' ' ? 0.06 : 0))) };
  });
  if (!ctx) return null;

  const total = HOLD.reduce((a, b) => a + b + MOVE, 0);
  let W = 0, H = 0, dpr = 1, count = 0;
  let scenes: Dot[][] = [];
  // each dot's own character: how far it strays sideways (none for most) and along the stream, its size, when it sets off
  let traits: { loose: boolean; stray: number; off: number; along: number; size: number; late: number; toss: number }[] = [];
  const lanes = Array.from({ length: 24 }, (_, i) => ({ speed: chance(i, 5) * 2 - 1, start: chance(i, 9) }));   // the streams run at different speeds
  let rows = 1, band = 1, span = 1, grain = 2, sway = 1;   // dots across the sea and across the ribbon; how far both reach; a dot's size on the way; the strength of the current
  const hub = { x: 0, y: 0, w: 1, h: 1 };     // the middle of the lettering, and the room around it

  function layout() {
    const box = canvas.getBoundingClientRect(), style = getComputedStyle(name), title = name.getBoundingClientRect();
    W = box.width; H = box.height;
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    const stacked = W < 600;
    const words = opts.words.map((w) => spell(w, style.fontFamily, stacked));
    const wide = Math.max(...words.flat().map((s) => Math.abs(s.x))) * 2 + 1;
    // whole device pixels, so every dot comes out the same
    const fit = Math.min(parseFloat(style.fontSize) * CELL, (W - 32) / wide);
    let pitch = Math.max(1, Math.round(fit * dpr)) / dpr;
    if (pitch * wide > W - 24) pitch -= 1 / dpr;
    const tall = Math.min(stacked ? title.height : title.height * 1.12, W * 0.33);
    const shapes = [...words, monogram(opts.logo, Math.round((tall / pitch) * FINE))];
    hub.x = W / 2; hub.y = title.top - box.top + title.height / 2;
    hub.w = (pitch * wide) / 2; hub.h = clamp(hub.w * 0.21, 70, 94);
    count = Math.max(...shapes.map((s) => s.length), words[1].length * SPLIT);
    // about as far apart along the sea and the ribbon as across them
    span = Math.min(W * 0.94, hub.w * 2.3); sway = clamp(span / 800, 0.5, 1); grain = clamp(0.24 * Math.sqrt((span * hub.h * 1.3) / count), 1.45, 2.5);
    rows = Math.round(clamp(Math.sqrt((count * hub.h * 1.2) / span), 8, 18)); band = Math.round(clamp(Math.sqrt((count * hub.h * 2.2) / span), 10, 20));
    traits = Array.from({ length: count }, (_, i) => {
      const loose = chance(i, 4) < LOOSE, a = chance(i, 1) * 2 - 1, b = chance(i, 2) * 2 - 1, d = chance(i, 3) * 2 - 1;
      return { loose, stray: loose ? a * Math.abs(a) : 0, off: b * (loose ? 0.3 : 0.03), along: 0.004 * b + (loose ? 0.035 * d : 0), size: 1 + 0.22 * d, late: chance(i, 7), toss: loose ? chance(i, 6) : 0 };
    });
    scenes = shapes.map((shape) => {
      // read from left to right, so a dot's next place is on the same side; where a shape needs fewer
      // dots, some share a place
      const m = middle(shape);
      const sorted = [...shape].sort((a, b) => a.x - b.x || a.y - b.y);
      return Array.from({ length: count }, (_, i) => {
        const s = sorted[Math.floor((i * sorted.length) / count)];
        // edges on whole pixels keep the squares sharp
        const r = Math.max(1, Math.round(s.r * 2 * pitch * dpr)) / dpr / 2;
        const px = Math.round((hub.x + (s.x - m.x) * pitch - r) * dpr) / dpr + r, py = Math.round((hub.y + (s.y - m.y) * pitch - r) * dpr) / dpr + r;
        return { x: px, y: py, r };
      });
    });
  }

  /** `from` turns into `to`; `p` runs from 0 to 1. Without `from` the dots appear on the way.
   *  `seed` changes the current, so no two moves are quite alike. */
  function draw(from: Dot[] | null, to: Dot[], p: number, twist: boolean, seed: number) {
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, W, H);
    const paths: (Path2D | undefined)[] = [];
    // the swell a word rides just before it breaks up and just after it has come together
    const ride = twist ? 0 : 0.3 * hub.h * smooth(clamp(p / 0.2)) * (1 - smooth(clamp((p - 0.74) / 0.26)));
    for (let i = 0; i < count; i++) {
      const b = to[i];
      let x = b.x, y = b.y, r = b.r, shade = 0, round = 0;
      if (p < 1) {
        const a = from?.[i], own = traits[i], u = (i + 0.5) / count, lag = LAG * u + STRAGGLE * own.late, time = p + seed;
        const e = a ? smooth(clamp((p - lag) / 0.27)) : 1, f = smooth(clamp((p - 0.55 - lag) / 0.28)), out = e * (1 - f);
        const lines = twist ? band : rows, lane = lanes[i % lines], k = (i % lines) / (lines - 1);
        const c = (Math.floor(i / lines) + lane.start) / Math.floor(count / lines) + own.along + 0.05 * lane.speed * (p - 0.5);
        let wx, wy, wr, glow, gone = own.loose ? 0.22 + 1.3 * Math.abs(own.stray) : 0;   // where the dot is on the way, and how far from the stream
        if (twist) {
          // a wide band wound around a line from left to right, seen a little from the side: violet and
          // large where it passes in front, small and dark where it comes round the back
          const side = k - 0.5 + sway * 0.26 * current(1.5 * c + 0.2, k, 1.2 * time) + 0.55 * own.stray;
          const full = Math.sin(Math.PI * clamp(0.05 + 0.9 * c)) ** 0.6, reach = 0.8 * hub.h * full * (1 + sway * 0.26 * current(1.1 * c + 0.6, 0.6 * k, 1.3 * time) + own.off);
          const turn = TURNS * c - 1.4 * p + side * (0.14 + 0.27 * full) + sway * 0.1 * current(0.9 * c, 0.4, time), near = wave(turn + 0.25);
          wx = (c - 0.5) * (span - 0.5 * hub.h) + 0.55 * reach * near + sway * 0.17 * hub.h * current(2 * c, 1.4 * side, 1.7 * time);
          wy = reach * wave(turn) + hub.h * (0.13 * current(1.8 * c + 0.4, 1.3 * side, 1.9 * time) - 0.15 * own.toss - 0.06);
          wr = grain * (0.9 + 0.42 * near); glow = 0.56 + 0.54 * near;
        } else {
          // rows of dots going back into the distance, with two swells running through them that throw up spray
          const z = k + sway * 0.2 * current(1.6 * c + 0.1, 1.2 * k, 1.1 * time) + 0.4 * own.stray + 0.1 * own.off;
          const swell = 0.68 * wave(2.2 * c - 1.7 * p + 0.25 * z + sway * 0.13 * current(1.2 * c, z, time)) + 0.3 * wave(3.7 * c - 2.3 * p - 0.4 * z) + sway * 0.38 * current(1.5 * c + 0.3, 1.1 * z, 1.5 * time);
          const spray = clamp(swell) * own.toss * own.toss;
          wx = (c - 0.5) * span * (0.8 + 0.2 * z) + sway * 0.17 * hub.h * current(2 * c, 1.3 * z, 1.6 * time);
          wy = hub.h * ((z - 0.5) * 1.08 - swell * (0.22 + 0.13 * z) - 0.6 * spray + 0.07 * current(2.6 * c, 1.5 * z, 2 * time) - 0.04);
          wr = grain * (0.7 + 0.4 * clamp(z, -0.2, 1.2)) * (1 + 0.35 * clamp(swell, -1)); glow = 0.5 + 0.6 * swell;
          gone += spray;
        }
        // what would reach the line below is held back, softly
        const low = wy - 0.7 * hub.h;
        if (low > 0) wy = 0.7 * hub.h + low / (1 + low / (0.17 * hub.h));
        gone = clamp(gone); wr *= own.size * (1 - 0.42 * gone);
        wx += hub.x; wy += hub.y;
        // between the word and the stream they tumble a little
        const tumble = hub.h * (own.loose ? 0.4 : 0.2) * 4 * (e * (1 - e) + f * (1 - f));
        const lift = ride && ride * (0.7 * wave(2.2 * u - 1.7 * p + 0.12) + 0.3 * wave(3.7 * u - 2.3 * p - 0.2));
        x = mix(mix(a?.x ?? 0, wx, e), b.x, f) + (tumble && tumble * current(3 * u, k + own.stray, 2 * time));
        y = mix(mix((a?.y ?? 0) - lift, wy, e), b.y - lift, f) + (tumble && 0.7 * tumble * (current(3 * u + 0.5, k + own.stray, 2 * time + 0.4) - 0.35)) - 0.17 * hub.h * out;   // lifted a little, clear of the line below
        r = mix(mix(a?.r ?? 0, wr, 1 - (1 - e) ** 7), b.r, f ** 6) *   // small as soon as it leaves, full size only on landing
          (a ? 1 : smooth(clamp((p - lag) / 0.3)));
        shade = Math.round(7 * clamp(out * glow)) + 8 * Math.round(3 * gone * out);   // the further out, the fainter
        round = clamp(out * 3);                           // square at rest, round on the move
      }
      if (r < 0.1) continue;
      const path = (paths[shade] ??= new Path2D());
      if (round > 0.95 || (round > 0.05 && !path.roundRect)) { path.moveTo(x + r, y); path.arc(x, y, r, 0, Math.PI * 2); }
      else if (round > 0.05) path.roundRect(x - r, y - r, r * 2, r * 2, r * round);
      else path.rect(x - r, y - r, r * 2, r * 2);
    }
    paths.forEach((path, i) => { if (path) { ctx!.globalAlpha = 1 - 0.2 * (i >> 3); ctx!.fillStyle = SHADES[i % 8]; ctx!.fill(path); } });
    ctx!.globalAlpha = 1;
  }

  let clock = 0, last = 0, raf = 0, visible = false, running = false, told = -1, drawn = -1;
  function show() {
    const round = Math.floor(clock / total);
    let t = clock % total, n = 0;
    while (n < HOLD.length - 1 && t >= MOVE + HOLD[n]) { t -= MOVE + HOLD[n]; n++; }
    const scene = round * HOLD.length + n, p = Math.min(1, t / MOVE);
    // a word that stands still is drawn once
    if (p < 1 || drawn !== scene) { draw(scene ? scenes[(n + HOLD.length - 1) % HOLD.length] : null, scenes[n], p, scene % 2 === 1, scene * 0.37); drawn = p < 1 ? -1 : scene; }
    greetings.forEach((g, i) => {
      const all = g.keys.length;
      let typed = 0, caret = false;
      if (i === n) {
        // the cursor shows up, the letters follow, and then it blinks at the end of the line
        const s = t - TYPE, idle = s - g.keys[all - 1] - 0.4;
        typed = g.keys.filter((at) => at <= s).length;
        caret = s > -0.35 && (idle < 0 || idle % (CARET * 2) >= CARET);
      } else if (scene && i === (n + HOLD.length - 1) % HOLD.length) {
        typed = Math.max(0, all - Math.ceil(t / ERASE));
        caret = t < all * ERASE + 0.2;
      }
      const now = `${typed}${caret}`;
      if (now === g.was) return;
      g.was = now;
      g.el.style.setProperty('--typed', `${(100 * typed) / all}%`);
      g.el.toggleAttribute('data-caret', caret);
    });
    const beat = Math.floor(clock / BEAT);
    if (beat > told) { told = beat; if (beat) opts.onBeat?.(beat); }
  }
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    // a frame can be stamped just before the moment the loop started: never run backwards
    clock += clamp((now - last) / 1000, 0, 0.05);
    last = now;
    show();
  }
  const sync = () => {
    cancelAnimationFrame(raf);
    if (visible && running && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };

  layout();
  let width = innerWidth;
  // phones fire resize when the address bar hides: only a new width needs a new layout
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; layout(); drawn = -1; if (running) show(); } });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);

  return {
    start() { if (!running) { running = true; sync(); } },
  };
}
