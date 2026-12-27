// The lettering under the hero robot, on a loop: RK Studio, the name, then the monogram, all in the
// same spot. One set of dots makes all three: they hold still, whirl around together, and settle as
// the next one. The small line above is typed out behind a text cursor and
// backspaced away. Everything follows one clock, which stops while the hero is out of view.

const INK = [11, 7, 18], VIOLET = [176, 38, 255];
const SHADES = Array.from({ length: 8 }, (_, i) => `rgb(${INK.map((c, k) => Math.round(c + (VIOLET[k] - c) * (i / 7))).join()})`);
const CELL = 0.1;             // the dot font (Doto) is drawn on a grid of a tenth of its size
const CAPS = 7;               // its capitals are this many dots tall
const DOT = 0.41;             // half a dot, in grid cells: the font's own (weight 800)
const GAP = 4;                // cells between two words
const LEADING = 10;           // cells from one line to the next
const FINE = 2;               // the monogram is drawn this much finer than the words
const SPLIT = 3;              // each dot breaks into at least this many while it whirls
const SWIRL = 3.1;            // from one word to the next: two swirls (s)
const SPIN = 1.5 * Math.PI;    // how far the galaxy between two words turns
const ARMS = 3;
const BEAT = 2.1;             // how often the line at the bottom changes (s)
const TYPE = SWIRL - 0.7;     // when the small line starts typing, as its word comes together (s)
const ERASE = 0.034;          // backspacing one of its letters (s)
const CARET = 0.53;           // the text cursor: this long on, this long off (s)
const HOLD = [2.2, 2.8, 2.4];   // RK Studio, the name, the monogram
const LOGO = { x: -1, w: 1000, h: 641 };   // the monogram's viewBox

type Spot = { x: number; y: number; r: number };          // where a dot rests and its size, in grid cells
type Dot = { x: number; y: number; r: number; turn: number; far: number };   // the same in px, and as an angle and distance on the swirl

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
const nearest = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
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

  const total = HOLD.reduce((a, b) => a + b + SWIRL, 0);
  let W = 0, H = 0, dpr = 1, count = 0;
  let scenes: Dot[][] = [];
  let galaxy: { turn: number; far: number }[] = [];   // where each dot goes between two words
  const hub = { x: 0, y: 0, w: 1, h: 1 };     // the ellipse the dots whirl on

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
    // the word is cut in as many parts as there are arms, and each part runs into its own arm
    galaxy = Array.from({ length: count }, (_, i) => {
      const part = (i * ARMS) / count, arm = Math.floor(part), along = part - arm, stray = (i * 0.618034) % 1 - 0.5, side = (i * 0.754878) % 1 - 0.5;
      const far = 0.1 + 0.9 * along ** 0.7;
      return { turn: (arm * Math.PI * 2) / ARMS - far * 3.6 + stray * 0.5 * (1.1 - 0.6 * far), far: far + side * 0.12 };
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
        const u = (px - hub.x) / hub.w, v = (py - hub.y) / hub.h;
        return { x: px, y: py, r, turn: Math.atan2(v, u), far: Math.hypot(u, v) };
      });
    });
  }

  /** `from` whirls into `to`; `p` runs from 0 to 1. Without `from` the dots appear on the swirl. */
  function draw(from: Dot[] | null, to: Dot[], p: number) {
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, W, H);
    const paths: (Path2D | undefined)[] = [];
    for (let i = 0; i < count; i++) {
      const b = to[i];
      let x = b.x, y = b.y, r = b.r, shade = 0, round = 0;
      if (p < 1) {
        const g = galaxy[i], a = from?.[i] ?? { ...b, turn: g.turn - Math.PI * 2, far: g.far * 1.08, r: 0 };
        // first swirl: the word winds up, the middle ahead of the rim, and runs into the arms of the
        // galaxy; second swirl: the galaxy spins, then unwinds into the next word
        const stray = (i * 0.618034) % 1, lag = 0.1 * Math.min(1, (a.far + b.far) / 2) + 0.05 * stray;
        const e = smooth(clamp((p - lag) / 0.44)), f = smooth(clamp((p - 0.42 - lag) / 0.43)), out = e * (1 - f);
        const met = g.turn + SPIN, gap = nearest(g.turn - a.turn), rest = nearest(b.turn - met);
        const angle = a.turn + (gap + Math.PI * 2) * e + SPIN * smooth(clamp((p - 0.12) / 0.76)) + (rest + Math.PI * 2) * f;
        const far = mix(mix(a.far, g.far, e), b.far, f);
        const near = Math.sin(angle) * out;               // towards you, or behind
        x = hub.x + Math.cos(angle) * far * hub.w * (1 - 0.18 * out);
        y = hub.y + Math.sin(angle) * far * hub.h * (1 - 0.2 * clamp(out * 4)) - 10 * out;   // flatter and lifted a little, clear of the line below
        r = (from ? mix(mix(a.r, b.r, 0.5 * e), b.r, f) : b.r * clamp(e * 2)) * (1 - 0.4 * out + 0.32 * near);
        shade = Math.round(7 * clamp(out * 1.1 * (0.78 + 0.34 * near)));
        round = clamp(out * 3);                           // square at rest, round on the move
      }
      if (r < 0.1) continue;
      const path = (paths[shade] ??= new Path2D());
      if (round > 0.95 || (round > 0.05 && !path.roundRect)) { path.moveTo(x + r, y); path.arc(x, y, r, 0, Math.PI * 2); }
      else if (round > 0.05) path.roundRect(x - r, y - r, r * 2, r * 2, r * round);
      else path.rect(x - r, y - r, r * 2, r * 2);
    }
    paths.forEach((path, i) => { if (path) { ctx!.fillStyle = SHADES[i]; ctx!.fill(path); } });
  }

  let clock = SWIRL * 0.1, last = 0, raf = 0, visible = false, running = false, told = -1, drawn = -1;
  function show() {
    const round = Math.floor(clock / total);
    let t = clock % total, n = 0;
    while (n < HOLD.length - 1 && t >= SWIRL + HOLD[n]) { t -= SWIRL + HOLD[n]; n++; }
    const scene = round * HOLD.length + n, p = Math.min(1, t / SWIRL);
    // a word that stands still is drawn once
    if (p < 1 || drawn !== scene) { draw(scene ? scenes[(n + HOLD.length - 1) % HOLD.length] : null, scenes[n], p); drawn = p < 1 ? -1 : scene; }
    greetings.forEach((g, i) => {
      const all = g.keys.length;
      let typed = 0, caret = false;
      if (i === n) {
        // the cursor shows up, the letters follow, and then it blinks at the end of the line
        const s = t - TYPE, idle = s - g.keys[all - 1] - 0.4;
        typed = g.keys.filter((at) => at <= s).length;
        caret = s > -CARET && (idle < 0 || idle % (CARET * 2) >= CARET);
      } else if (scene && i === (n + HOLD.length - 1) % HOLD.length) {
        typed = Math.max(0, all - Math.ceil(t / ERASE));
        caret = t < all * ERASE + CARET;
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
