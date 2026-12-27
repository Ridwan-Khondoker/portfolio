// The lettering under the hero robot, on a loop: RK Studio, the name, then the monogram, all in the
// same spot. One set of dots makes all three: they hold still, whirl around together, and settle as
// the next one. The small line above changes behind a block. Everything follows one clock, which
// stops while the hero is out of view.

const INK = [11, 7, 18], VIOLET = [176, 38, 255];
const SHADES = Array.from({ length: 8 }, (_, i) => `rgb(${INK.map((c, k) => Math.round(c + (VIOLET[k] - c) * (i / 7))).join()})`);
const CELL = 0.1;             // the dot font (Doto) is drawn on a grid of a tenth of its size
const CAPS = 7;               // its capitals are this many dots tall
const DOT = 0.41;             // half a dot, in grid cells: the font's own (weight 800)
const GAP = 4;                // cells between two words
const LEADING = 10;           // cells from one line to the next
const FINE = 2;               // the monogram is drawn this much finer than the words
const SPLIT = 3;              // each dot breaks into at least this many while it whirls
const SWIRL = 2;              // from one word to the next (s)
const BLOCK = 0.8;            // the block passing over the small line (s)
const HOLD = [2.3, 3, 2.6];   // RK Studio, the name, the monogram
const LOGO = { x: -1, w: 1000, h: 641 };   // the monogram's viewBox

type Spot = { x: number; y: number; r: number };          // where a dot rests and its size, in grid cells
type Dot = { x: number; y: number; r: number; turn: number; far: number };   // the same in px, and as an angle and distance on the swirl

export type LetteringOptions = {
  /** The two phrases, in order. */
  words: string[];
  /** Path data of the monogram. */
  logo: string[];
  /** Called once per word or logo, while it stands still. */
  onScene?: (count: number) => void;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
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
  const greetings = [...host.querySelectorAll<HTMLElement>('[data-greeting]')];
  if (!ctx) return null;

  const total = HOLD.reduce((a, b) => a + b + SWIRL, 0);
  let W = 0, H = 0, dpr = 1, count = 0;
  let scenes: Dot[][] = [];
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
        const a = from?.[i] ?? { ...b, turn: i * 2.399963, far: 0.94 * Math.sqrt((i + 0.5) / count), r: 0 };
        // the middle leads and the rim follows, which winds the word up into a spiral; the parts of
        // one dot leave a moment apart and drift from each other on the way
        const stray = (i * 0.618034) % 1;
        const t = clamp(p * 1.4 - 0.28 * Math.min(1, (a.far + b.far) / 2) - 0.12 * stray), e = smooth(t), out = Math.sin(Math.PI * t);
        let gap = b.turn - a.turn;
        gap = Math.atan2(Math.sin(gap), Math.cos(gap));
        const angle = a.turn + (gap + Math.PI * 2) * e, far = mix(a.far, b.far, e) * (1 - 0.28 * out) + 0.16 * (stray - 0.4) * out;
        const near = Math.sin(angle) * out;               // towards you, or behind
        x = hub.x + Math.cos(angle) * far * hub.w;
        y = hub.y + Math.sin(angle) * far * hub.h - 10 * out;   // lifted a little, clear of the line below
        r = mix(a.r, b.r, from ? e : clamp(t * 3)) * (1 - 0.42 * out + 0.3 * near);
        shade = Math.round(7 * clamp(out * 1.25 * (0.75 + 0.35 * near)));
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

  let clock = 0, last = 0, raf = 0, visible = false, running = false, told = -1, drawn = -1;
  function show() {
    const round = Math.floor(clock / total);
    let t = clock % total, n = 0;
    while (n < HOLD.length - 1 && t >= SWIRL + HOLD[n]) { t -= SWIRL + HOLD[n]; n++; }
    const scene = round * HOLD.length + n, p = Math.min(1, t / SWIRL);
    // a word that stands still is drawn once
    if (p < 1 || drawn !== scene) { draw(scene ? scenes[(n + HOLD.length - 1) % HOLD.length] : null, scenes[n], p); drawn = p < 1 ? -1 : scene; }
    greetings.forEach((g, i) => {
      // the block closes from the left, the words change under it, and it leaves to the right
      const enter = i === n, leave = !!scene && i === (n + HOLD.length - 1) % HOLD.length;
      const u = enter ? (t - SWIRL + 0.45) / BLOCK : leave ? t / BLOCK : -1;
      g.toggleAttribute('data-on', enter ? u >= 0.5 : leave && u < 0.5);
      g.style.setProperty('--out', `${100 * smooth(clamp(u * 2))}%`);
      g.style.setProperty('--in', `${100 * smooth(clamp(u * 2 - 1))}%`);
    });
    if (p === 1 && t > SWIRL + 0.6 && scene > told) { told = scene; opts.onScene?.(scene); }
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
