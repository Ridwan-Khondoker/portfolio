// The lettering under the hero robot, on a loop: RK Studio is written in blocks, lights up and is
// cut away in strips; the name follows and is cut away in columns; then the monogram draws itself
// in dots, sets solid and breaks into tiles, and it starts again.
// Everything is a grid of dots on one canvas. Words come from the site's dot font, the monogram
// from its own paths, so changing either changes this too. What is on screen depends only on the
// loop's clock, which stops while the hero is out of view.

const INK = '#0b0712';
const VIOLET = '#b026ff';
const FONT = '"RK Dots"';
const PITCH = 0.07;           // the font's dot spacing, in em
const CAP = 10;               // dots in the height of a capital
const LOGO_ROWS = 22;
const LOGO = { x: -1, y: 0, w: 1000, h: 641 };   // the monogram's viewBox

type Dot = { x: number; y: number; r: number; at: number };  // grid position, size, moment it appears (s)
type Letter = { x0: number; x1: number; y0: number; y1: number; dots: Dot[] };
type Block = { a0: number; a1: number; b0: number; b1: number; delay: number; dir: 1 | -1; size: number; hot: boolean; shift: number };
type Cut = 'strips' | 'columns' | 'tiles';
type Scene = {
  greet: string; letters: Letter[]; cols: number; rows: number;
  pitch: number; left: number; top: number;
  written: number; cutAt: number; cut: Cut; blocks: Block[]; logo: boolean;
};

export type LetteringOptions = {
  studio: string;
  name: string;
  /** Path data of the monogram: the bowl, the long stroke, the leg. */
  logo: string[];
  /** Called once per scene, while the lettering stands still. */
  onScene?: (count: number) => void;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
// small repeatable random numbers, so a cut looks the same after a resize
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

const CUT = 0.62;             // how long one block takes to cross
const OVERLAP = 0.3;          // the next scene starts this long before the last block has left

/** How much of each grid cell the drawing covers. */
function measure(cols: number, rows: number, paint: (c: CanvasRenderingContext2D, cell: number) => void) {
  const cell = 8;
  const c = document.createElement('canvas');
  c.width = Math.max(1, cols * cell); c.height = Math.max(1, rows * cell);
  const x = c.getContext('2d', { willReadFrequently: true })!;
  paint(x, cell);
  const px = x.getImageData(0, 0, c.width, c.height).data;
  return (col: number, row: number) => {
    let sum = 0;
    for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) sum += px[((row * cell + j) * c.width + col * cell + i) * 4 + 3];
    return sum / (cell * cell * 255);
  };
}

function word(lines: string[]) {
  const probe = document.createElement('canvas').getContext('2d')!;
  const size = 8 / PITCH;
  const font = `700 ${size}px ${FONT}, sans-serif`;
  probe.font = font;
  const at = (s: string) => Math.round(probe.measureText(s).width / 8);
  const cols = Math.max(...lines.map(at));
  const lineRows = CAP + 3;
  const letters: Letter[] = [];
  lines.forEach((line, n) => {
    const width = at(line) - 1; // the last letter's own spacing doesn't count
    const from = Math.round((cols - 1 - width) / 2);
    const ink = measure(at(line) + 1, CAP, (c, cell) => { c.font = font; c.textBaseline = 'alphabetic'; c.fillText(line, 0, CAP * cell); });
    for (let i = 0; i < line.length; i++) {
      const dots: Dot[] = [];
      for (let x = at(line.slice(0, i)); x < at(line.slice(0, i + 1)); x++) {
        for (let y = 0; y < CAP; y++) {
          const k = ink(x, y);
          if (k > 0.06) dots.push({ x: x + from, y: y + n * lineRows, r: Math.sqrt(k / Math.PI), at: 0 });
        }
      }
      if (!dots.length) continue;
      const xs = dots.map((d) => d.x), ys = dots.map((d) => d.y);
      letters.push({ x0: Math.min(...xs), x1: Math.max(...xs) + 1, y0: Math.min(...ys), y1: Math.max(...ys) + 1, dots });
    }
  });
  return { letters, cols: cols - 1, rows: lines.length * lineRows - 3 };
}

/** The monogram in dots, each with the moment the pen reaches it. */
function monogram(paths: string[]) {
  const rows = LOGO_ROWS, unit = LOGO.h / rows, cols = Math.ceil(LOGO.w / unit);
  // [start, length] in seconds, and how far along its stroke a point lies (0-1)
  const strokes: [number, number, (x: number, y: number) => number][] = [
    [0.35, 0.65, (x, y) => {
      if (x > 196 && y < 164) return (667 - x) / 1028;
      if (x > 196) return (816 + x - 196) / 1028;
      return (471 + 110 * Math.atan2(196 - x, 164 - y)) / 1028;
    }],
    [0, 0.5, (_x, y) => 1 - y / LOGO.h],
    [0.95, 0.3, (_x, y) => (y - 316) / 325],
  ];
  const letters = paths.map((d, i) => {
    const [start, length, along] = strokes[i];
    const ink = measure(cols, rows, (c, cell) => { c.scale(cell / unit, cell / unit); c.translate(-LOGO.x, 0); c.fill(new Path2D(d)); });
    const dots: Dot[] = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const k = ink(x, y);
      if (k > 0.3) dots.push({ x, y, r: 0.46 * Math.sqrt(k), at: start + length * clamp(along((x + 0.5) * unit + LOGO.x, (y + 0.5) * unit)) });
    }
    return { x0: 0, x1: cols, y0: 0, y1: rows, dots };
  });
  return { letters, cols, rows };
}

function cutBlocks(cut: Cut, cols: number, rows: number, seed: number): Block[] {
  const rnd = seeded(seed);
  const list: Block[] = [];
  if (cut === 'tiles') {
    const s = 4;
    for (let y = 0; y < rows; y += s) for (let x = 0; x < cols; x += s) {
      list.push({ a0: x, a1: Math.min(cols, x + s), b0: y, b1: Math.min(rows, y + s), delay: 0.3 * (x / cols) + 0.25 * rnd(), dir: 1, size: s, hot: rnd() < 0.3, shift: 0 });
    }
    return list;
  }
  // strips run across the word, columns run down it
  const [length, breadth] = cut === 'strips' ? [cols, rows] : [rows, cols];
  let b = 0, i = 0;
  while (b < breadth) {
    const w = cut === 'strips' ? 1 + Math.floor(rnd() * 3) : 3 + Math.floor(rnd() * 6);
    list.push({
      a0: 0, a1: length, b0: b, b1: Math.min(breadth, b + w), delay: 0.12 + 0.34 * rnd(), dir: i % 2 ? -1 : 1,
      size: length * (0.18 + 0.3 * rnd()), hot: rnd() < 0.35, shift: cut === 'strips' ? 1 + Math.floor(rnd() * 4) : 1,
    });
    b += w; i++;
  }
  return list;
}

export function initLettering(host: HTMLElement, canvas: HTMLCanvasElement, opts: LetteringOptions) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let W = 0, H = 0, dpr = 1, greetSize = 18;
  let scenes: Scene[] = [];
  let starts: number[] = [];
  let total = 1;
  const solid = new Path2D(opts.logo.join(' '));
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: false, k: 0 };

  function layout() {
    const box = canvas.getBoundingClientRect();
    const heading = host.querySelector<HTMLElement>('[data-title]')!;
    const title = heading.getBoundingClientRect();
    const spacing = parseFloat(getComputedStyle(heading).fontSize) * PITCH;
    const greet = host.querySelector<HTMLElement>('[data-greet]')!;
    const greetBox = greet.getBoundingClientRect();
    greetSize = parseFloat(getComputedStyle(greet).fontSize);
    W = box.width; H = box.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);

    const room = Math.min(W - 40, 1280);
    const narrow = W < 600;                         // phones: words stack in two lines
    const top = title.top - box.top, tall = title.height;
    const snap = (p: number) => Math.max(1, Math.floor(p * dpr * 2) / (dpr * 2));
    const lines = (s: string) => (narrow ? s.split(' ') : [s]);
    const place = (w: { letters: Letter[]; cols: number; rows: number }, y: number, h: number, limit: number) => {
      const pitch = snap(Math.min(room / w.cols, h / w.rows, limit));
      return { ...w, pitch, left: (W - w.cols * pitch) / 2, top: y + (h - w.rows * pitch) / 2 };
    };
    const name = place(word(lines(opts.name)), top, tall, spacing);
    const studio = place(word(lines(opts.studio)), top, tall, name.pitch * 1.25);
    const mark = place(monogram(opts.logo), greetBox.top - box.top, title.bottom - greetBox.top, 40);

    const scene = (p: typeof name, greeting: string, cut: Cut, hold: number, seed: number, logo = false): Scene => {
      const written = logo ? 1.35 : 0.3 + writeStep(p.letters.length) * p.letters.length + 0.3;
      return { ...p, greet: greeting, cut, written, cutAt: written + hold, blocks: cutBlocks(cut, p.cols, p.rows, seed), logo };
    };
    scenes = [
      scene(studio, 'Welcome to', 'strips', 2.5, 7),
      scene(name, "Hello, I'm", 'columns', 3.1, 23),
      scene(mark, '', 'tiles', 3, 41, true),
    ];
    starts = []; total = 0;
    for (const s of scenes) { starts.push(total); total += s.cutAt + leave(s) - OVERLAP; }
  }

  const writeStep = (n: number) => Math.min(0.075, 0.95 / n);
  const leave = (s: Scene) => Math.max(...s.blocks.map((b) => b.delay)) + (s.cut === 'tiles' ? 0.42 : CUT);

  // Dots are collected per shade and drawn in one go each.
  const shades = [INK, '#2c0d43', '#4d1473', '#6e1aa4', '#8f20d1', VIOLET].map((fill) => ({ fill, path: null as Path2D | null }));
  const dot = (x: number, y: number, r: number, heat: number) => {
    if (r < 0.15) return;
    const s = shades[Math.round(clamp(heat) * (shades.length - 1))];
    s.path ??= new Path2D();
    s.path.moveTo(x + r, y);
    s.path.arc(x, y, r, 0, Math.PI * 2);
  };
  const rects: [number, number, number, number, boolean][] = [];

  function drawScene(s: Scene, t: number) {
    const P = s.pitch, X = (c: number) => s.left + c * P, Y = (r: number) => s.top + r * P;
    const cutting = t - s.cutAt;
    const end = leave(s);
    if (t < 0 || cutting > end) return;

    // the greeting types in above the word and goes with it
    if (s.greet) {
      const shown = Math.ceil(s.greet.length * clamp(t / 0.35));
      const gone = Math.ceil(s.greet.length * clamp(cutting / 0.3));
      const size = greetSize;
      ctx!.font = `600 ${size}px "JetBrains Mono", ui-monospace, monospace`;
      ctx!.textAlign = 'left'; ctx!.textBaseline = 'top'; ctx!.fillStyle = '#7200bf';
      const full = ctx!.measureText(s.greet).width, char = full / s.greet.length, x0 = (W - full) / 2;
      const y0 = Math.max(0, host.querySelector<HTMLElement>('[data-greet]')!.offsetTop - canvas.offsetTop);
      if (shown > gone) ctx!.fillText(s.greet.slice(gone, shown), x0 + gone * char, y0);
      const caret = t < 0.45 ? shown : cutting > 0 && cutting < 0.32 ? gone : -1;
      if (caret >= 0) { ctx!.fillStyle = VIOLET; ctx!.fillRect(x0 + caret * char, y0, char, size); }
    }

    // the monogram sets solid once drawn, and opens up into dots again just before it is cut
    const set = s.logo ? inOut(clamp((t - s.written) / 0.45)) * (1 - inOut(clamp((cutting + 0.35) / 0.35))) : 0;
    // a wave of light crosses the word (twice across the solid monogram, as a band)
    const wave = (t - s.written - 0.35) / 1.1;
    const step = writeStep(s.letters.length);

    s.letters.forEach((l, i) => {
      // written: a block opens over the letter, then slides off it
      let edge = Infinity;
      if (!s.logo) {
        const k = (t - 0.2 - i * step) / 0.4;
        if (k <= 0) return;
        const grow = out(clamp(k / 0.4)), off = inOut(clamp((k - 0.4) / 0.6));
        edge = l.x0 + (l.x1 - l.x0) * off;
        if (off < 1) {
          rects.push([X(edge), Y(l.y0), (l.x0 + (l.x1 - l.x0) * grow - edge) * P, (l.y1 - l.y0) * P, i % 4 === 1]);
          if (off === 0) return;
        }
      }
      for (const d of l.dots) {
        if (d.x >= edge) continue;
        let r = d.r * P, heat = 0, x = X(d.x + 0.5), y = Y(d.y + 0.5);
        if (s.logo) {
          const age = (t - d.at) / 0.3;
          if (age <= 0) continue;
          if (age < 1) { r *= age < 0.45 ? 1.5 * (age / 0.45) : 1.5 - 0.5 * ((age - 0.45) / 0.55); heat = 1 - age; }
          r *= 1 + 0.4 * set;
          if (set > 0.98) continue;
        } else if (wave > 0 && wave < 1.4) {
          const w = 1 - Math.abs(wave * 1.2 - (d.x + d.y * 0.7) / (s.cols + 7) - 0.1) / 0.13;
          if (w > 0) { r *= 1 + 0.22 * w; heat = w; y -= w * P * 0.35; }
        }
        if (cutting > 0) {
          const moved = blockShift(s, d, cutting);
          if (moved === null) continue;
          x += moved[0] * P; y += moved[1] * P;
        }
        if (pointer.k > 0.01) {
          const dx = x - pointer.x, dy = y - pointer.y, dist = Math.hypot(dx, dy) || 1, R = Math.min(110, W * 0.2);
          if (dist < R) {
            const f = (1 - dist / R) ** 2 * pointer.k;
            x += (dx / dist) * f * 26; y += (dy / dist) * f * 26; heat = Math.max(heat, f * 1.6); r *= 1 - 0.25 * f;
          }
        }
        dot(x, y, r, heat);
      }
    });

    if (set > 0) {
      const scale = (s.rows * P) / LOGO.h;
      ctx!.save();
      ctx!.translate(s.left - LOGO.x * scale, s.top);
      ctx!.scale(scale, scale);
      ctx!.globalAlpha = set;
      ctx!.fillStyle = INK;
      ctx!.fill(solid);
      ctx!.globalAlpha = 1;
      ctx!.clip(solid);
      ctx!.fillStyle = VIOLET;
      for (const [from, width] of [[0.25, 190], [0.42, 70], [1.35, 190], [1.52, 70]]) {
        const k = (t - s.written - 0.3 - from) / 0.75;
        if (k <= 0 || k >= 1) continue;
        // slanted like the monogram's own long stroke
        const x = -900 + inOut(k) * 2100;
        ctx!.beginPath(); ctx!.moveTo(x, LOGO.h); ctx!.lineTo(x + 756, 0); ctx!.lineTo(x + 756 + width, 0); ctx!.lineTo(x + width, LOGO.h); ctx!.fill();
      }
      ctx!.restore();
    }

    if (cutting > 0) for (const b of s.blocks) {
      const r = blockRect(s, b, cutting);
      if (r) rects.push([X(r[0]), Y(r[1]), (r[2] - r[0]) * P, (r[3] - r[1]) * P, b.hot]);
    }
  }

  // Where a block is at this moment, in dots: it opens at one end, crosses, and closes at the other.
  function blockRect(s: Scene, b: Block, t: number): [number, number, number, number] | null {
    const k = t - b.delay;
    if (s.cut === 'tiles') {
      const f = k / 0.42;
      if (f <= 0 || f >= 1) return null;
      const g = f < 0.45 ? out(f / 0.45) : 1 - inOut((f - 0.45) / 0.55);
      const cx = (b.a0 + b.a1) / 2, cy = (b.b0 + b.b1) / 2, w = ((b.a1 - b.a0) / 2) * g, h = ((b.b1 - b.b0) / 2) * g;
      return [cx - w, cy - h, cx + w, cy + h];
    }
    const f = k / CUT;
    if (f <= 0 || f >= 1) return null;
    const [a, z] = span(b, f);
    if (z <= a) return null;
    return s.cut === 'strips' ? [a, b.b0, z, b.b1] : [b.b0, a, b.b1, z];
  }
  function span(b: Block, f: number): [number, number] {
    const pad = 2, lo = b.a0 - pad, hi = b.a1 + pad, head = lo + inOut(f) * (hi - lo + b.size), tail = head - b.size;
    return b.dir > 0 ? [Math.max(lo, tail), Math.min(hi, head)] : [Math.max(lo, lo + hi - head), Math.min(hi, lo + hi - tail)];
  }
  // How far the cut has pushed a dot, or null once a block has taken it.
  function blockShift(s: Scene, d: Dot, t: number): [number, number] | null {
    if (s.cut === 'tiles') {
      const b = s.blocks.find((q) => d.x >= q.a0 && d.x < q.a1 && d.y >= q.b0 && d.y < q.b1);
      return b && (t - b.delay) / 0.42 > 0.4 ? null : [0, 0];
    }
    const along = s.cut === 'strips' ? d.x : d.y, across = s.cut === 'strips' ? d.y : d.x;
    const b = s.blocks.find((q) => across >= q.b0 && across < q.b1);
    if (!b) return [0, 0];
    const slide = b.dir * b.shift * out(clamp(t / 0.16));
    const f = (t - b.delay) / CUT;
    if (f > 0) {
      const [a, z] = span(b, Math.min(f, 0.999));
      if (b.dir > 0 ? along + slide + 0.5 < z : along + slide + 0.5 > a) return null;
    }
    return s.cut === 'strips' ? [slide, 0] : [0, slide];
  }

  function draw(t: number) {
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, W, H);
    for (const s of shades) s.path = null;
    rects.length = 0;
    const at = t % total;
    scenes.forEach((s, i) => {
      drawScene(s, at - starts[i]);
      // the last scene's end overlaps the loop's beginning
      if (i === scenes.length - 1 && t >= total) drawScene(s, at + total - starts[i]);
    });
    for (const s of shades) if (s.path) { ctx!.fillStyle = s.fill; ctx!.fill(s.path); }
    for (const [x, y, w, h, hot] of rects) { ctx!.fillStyle = hot ? VIOLET : INK; ctx!.fillRect(x, y, w, h); }
  }

  // Between the wave and the cut nothing moves, so nothing is redrawn.
  const moving = (t: number) => scenes.some((s, i) => {
    const at = (t % total) - starts[i], cutting = at - s.cutAt;
    if (i === scenes.length - 1 && at + total - s.cutAt < leave(s)) return true;
    if (at < 0 || cutting > leave(s)) return false;
    return at < s.written + (s.logo ? 2.7 : 2) || cutting > -0.4;
  });

  let clock = 0, last = 0, raf = 0, visible = false, running = false, told = -1, settled = false;
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    clock += dt;
    pointer.x += (pointer.tx - pointer.x) * 0.22; pointer.y += (pointer.ty - pointer.y) * 0.22;
    pointer.k += ((pointer.on ? 1 : 0) - pointer.k) * 0.1;
    const still = !moving(clock) && pointer.k < 0.01;
    if (!still || !settled) draw(clock);
    settled = still;
    // tell the page once per scene, when the word has been written and stands still
    const loops = Math.floor(clock / total), at = clock % total;
    let n = -1;
    scenes.forEach((s, i) => { if (at - starts[i] > s.written + 0.9) n = loops * scenes.length + i; });
    if (n > told) { told = n; opts.onScene?.(n); }
  }
  const sync = () => {
    cancelAnimationFrame(raf);
    if (visible && running && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };

  layout();
  let width = innerWidth;
  // phones fire resize when the address bar hides: only a new width needs a new layout
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; layout(); draw(clock); settled = false; } });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = canvas.getBoundingClientRect();
    pointer.tx = e.clientX - r.left; pointer.ty = e.clientY - r.top;
    const near = pointer.ty > -60 && pointer.ty < r.height + 60;
    if (near && !pointer.on && pointer.k < 0.05) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    pointer.on = near;
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer.on = false; });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);

  return {
    start() { if (!running) { running = true; sync(); } },
  };
}
