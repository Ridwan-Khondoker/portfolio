// The lettering under the hero robot, on a loop: RK Studio, the name, then the monogram.
// The words are plain text. One solid block per line slides over them, the words change while they
// are covered, and the block slides off again. The monogram draws itself in dots on a canvas, sets
// solid and breaks into tiles. All of it follows one clock, which stops while the hero is out of view.

const INK = '#0b0712';
const VIOLET = '#b026ff';
const COVER = 0.42;           // the block closing over a line (s)
const OPEN = 0.5;             // and sliding off it
const STAGGER = 0.07;         // each line starts this long after the one above
const HOLD = { studio: 2.7, name: 3.3, logo: 3 };
const LOGO_ROWS = 22;         // the monogram's height in dots
const LOGO = { x: -1, w: 1000, h: 641 };   // its viewBox

type Dot = { x: number; y: number; r: number; at: number };            // grid position, size, moment it appears (s)
type Tile = { x: number; y: number; w: number; h: number; delay: number; hot: boolean };
type Line = { x: number; y: number; w: number; h: number; parts: HTMLElement[] };
type Swap = { at: number; from: Line[] | null; to: Line[] | null };

export type LetteringOptions = {
  /** Path data of the monogram: the bowl, the long stroke, the leg. */
  logo: string[];
  /** Called once per word or logo, while it stands still. */
  onScene?: (count: number) => void;
};

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const out = (t: number) => 1 - (1 - t) ** 3;
// small repeatable random numbers, so the tiles look the same after a resize
const seeded = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

/** The monogram in dots, each with the moment the pen reaches it. */
function monogram(paths: string[]) {
  const rows = LOGO_ROWS, unit = LOGO.h / rows, cols = Math.ceil(LOGO.w / unit), cell = 8;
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
  const c = document.createElement('canvas');
  c.width = cols * cell; c.height = rows * cell;
  const ink = c.getContext('2d', { willReadFrequently: true })!;
  const dots: Dot[] = [];
  paths.forEach((d, i) => {
    const [start, length, along] = strokes[i];
    ink.setTransform(1, 0, 0, 1, 0, 0);
    ink.clearRect(0, 0, c.width, c.height);
    ink.setTransform(cell / unit, 0, 0, cell / unit, (-LOGO.x * cell) / unit, 0);
    ink.fill(new Path2D(d));
    const px = ink.getImageData(0, 0, c.width, c.height).data;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      let sum = 0;
      for (let j = 0; j < cell; j++) for (let k = 0; k < cell; k++) sum += px[((y * cell + j) * c.width + x * cell + k) * 4 + 3];
      const cover = sum / (cell * cell * 255);
      if (cover > 0.3) dots.push({ x, y, r: 0.46 * Math.sqrt(cover), at: start + length * clamp(along((x + 0.5) * unit + LOGO.x, (y + 0.5) * unit)) });
    }
  });
  const rnd = seeded(41), size = 4, tiles: Tile[] = [];
  for (let y = 0; y < rows; y += size) for (let x = 0; x < cols; x += size) {
    tiles.push({ x, y, w: Math.min(size, cols - x), h: Math.min(size, rows - y), delay: 0.3 * (x / cols) + 0.25 * rnd(), hot: rnd() < 0.3 });
  }
  return { dots, tiles, cols, rows };
}

const DRAWN = 1.35;           // the monogram is complete
const TILE = 0.42;            // one tile opening and closing
const CUT_AT = DRAWN + HOLD.logo;
const LOGO_END = CUT_AT + 0.55 + TILE;

export function initLettering(host: HTMLElement, opts: LetteringOptions) {
  const canvas = host.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  const words = [...host.querySelectorAll<HTMLElement>('[data-word]')];
  const blocks = [...host.querySelectorAll<HTMLElement>('[data-block]')];
  if (!ctx || words.length < 2) return null;

  const mark = monogram(opts.logo), solid = new Path2D(opts.logo.join(' '));
  const parts = [...host.querySelectorAll<HTMLElement>('[data-word] span')];
  let W = 0, H = 0, dpr = 1, pitch = 1, left = 0, top = 0;
  let lines: Line[][] = [];

  // the clock: when each block pass starts, when the monogram does, and how long a round takes
  const pass = COVER + OPEN + STAGGER * 2;
  const toName = pass + HOLD.studio, toLogo = toName + pass + HOLD.name, logoAt = toLogo + COVER + 0.2;
  const total = logoAt + LOGO_END - 0.2;
  const still = [pass + 0.9, toName + pass + 0.9, logoAt + DRAWN + 0.9];
  const swaps = (): Swap[] => [
    { at: 0, from: null, to: lines[0] },
    { at: toName, from: lines[0], to: lines[1] },
    { at: toLogo, from: lines[1], to: null },
  ];

  function layout() {
    const box = canvas.getBoundingClientRect();
    W = box.width; H = box.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    // parts that sit side by side share a line, and so a block
    lines = words.map((word) => {
      const found: Line[] = [];
      for (const part of word.querySelectorAll<HTMLElement>('span')) {
        const r = part.getBoundingClientRect(), x = r.left - box.left, y = r.top - box.top, prev = found.at(-1);
        if (prev && Math.abs(prev.y - y) < 2) { prev.w = x + r.width - prev.x; prev.parts.push(part); }
        else found.push({ x, y, w: r.width, h: r.height, parts: [part] });
      }
      // tight letter spacing lets the outer letters reach past their box
      return found.map((l) => ({ ...l, x: l.x - l.h * 0.06, w: l.w + l.h * 0.12 }));
    });
    const first = lines[1][0], last = lines[1].at(-1)!;
    const tall = last.y + last.h - first.y;
    pitch = Math.floor(Math.min((W - 40) / mark.cols, tall / mark.rows) * dpr * 2) / (dpr * 2);
    left = (W - mark.cols * pitch) / 2; top = first.y + (tall - mark.rows * pitch) / 2;
  }

  /** Which lines show, and where their blocks are. */
  function placeWords(t: number) {
    const shown = new Set<HTMLElement>();
    const at = new Map<number, [number, number, number, number]>();
    swaps().forEach((s, n, all) => {
      const until = all[n + 1]?.at ?? Infinity;
      const count = Math.max(s.from?.length ?? 0, s.to?.length ?? 0);
      for (let i = 0; i < count; i++) {
        const a = s.from?.[i], b = s.to?.[i], u = t - s.at - i * STAGGER;
        if (u >= COVER && t < until) b?.parts.forEach((p) => shown.add(p));
        if (u < COVER && t >= s.at) a?.parts.forEach((p) => shown.add(p));
        if (u <= 0 || u >= COVER + OPEN) continue;
        const both = [a, b].filter((l) => l !== undefined);
        // it closes from the start of the word that is there, wide enough for the one that comes
        const x0 = Math.min(...both.map((l) => l.x)), x1 = Math.max(...both.map((l) => l.x + l.w));
        const head = inOut(clamp(u / COVER)), tail = inOut(clamp((u - COVER) / OPEN));
        const from = both[0].x + (x0 - both[0].x) * head, to = both[0].x + (x1 - both[0].x) * head;
        const start = from + (to - from) * tail;
        at.set(i, [start, both[0].y, to - start, both[0].h]);
      }
    });
    for (const p of parts) p.style.visibility = shown.has(p) ? 'visible' : 'hidden';
    blocks.forEach((b, i) => {
      const r = at.get(i);
      b.style.visibility = r ? 'visible' : 'hidden';
      if (r) b.style.transform = `translate(${r[0]}px, ${r[1]}px) scale(${r[2]}, ${r[3]})`;
    });
  }

  // Dots are collected per shade and drawn in one go each.
  const shades = [INK, '#2c0d43', '#4d1473', '#6e1aa4', '#8f20d1', VIOLET];
  let blank = true;
  function drawLogo(t: number) {
    const on = t > 0 && t < LOGO_END;
    if (!on && blank) return;
    blank = !on;
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, W, H);
    if (!on) return;
    const cutting = t - CUT_AT;
    // it sets solid once drawn, and opens up into dots again just before it is cut
    const set = inOut(clamp((t - DRAWN) / 0.45)) * (1 - inOut(clamp((cutting + 0.35) / 0.35)));
    const paths: (Path2D | undefined)[] = [];
    if (set < 0.98) for (const d of mark.dots) {
      const age = (t - d.at) / 0.3;
      if (age <= 0) continue;
      if (cutting > 0) {
        const tile = mark.tiles.find((q) => d.x >= q.x && d.x < q.x + q.w && d.y >= q.y && d.y < q.y + q.h);
        if (tile && (cutting - tile.delay) / TILE > 0.4) continue;
      }
      let r = d.r * pitch * (1 + 0.4 * set);
      if (age < 1) r *= age < 0.45 ? 1.5 * (age / 0.45) : 1.5 - 0.5 * ((age - 0.45) / 0.55);
      if (r < 0.15) continue;
      const path = (paths[age < 1 ? Math.round((1 - age) * (shades.length - 1)) : 0] ??= new Path2D());
      const x = left + (d.x + 0.5) * pitch, y = top + (d.y + 0.5) * pitch;
      path.moveTo(x + r, y);
      path.arc(x, y, r, 0, Math.PI * 2);
    }
    paths.forEach((p, i) => { if (p) { ctx!.fillStyle = shades[i]; ctx!.fill(p); } });

    if (set > 0) {
      const scale = (mark.rows * pitch) / LOGO.h;
      ctx!.save();
      ctx!.translate(left - LOGO.x * scale, top);
      ctx!.scale(scale, scale);
      ctx!.globalAlpha = set;
      ctx!.fillStyle = INK;
      ctx!.fill(solid);
      ctx!.globalAlpha = 1;
      ctx!.clip(solid);
      ctx!.fillStyle = VIOLET;
      // two passes of light, slanted like the monogram's own long stroke
      for (const [from, width] of [[0.25, 190], [0.42, 70], [1.35, 190], [1.52, 70]]) {
        const k = (t - DRAWN - 0.3 - from) / 0.75;
        if (k <= 0 || k >= 1) continue;
        const x = -900 + inOut(k) * 2100;
        ctx!.beginPath(); ctx!.moveTo(x, LOGO.h); ctx!.lineTo(x + 756, 0); ctx!.lineTo(x + 756 + width, 0); ctx!.lineTo(x + width, LOGO.h); ctx!.fill();
      }
      ctx!.restore();
    }
    if (cutting > 0) for (const q of mark.tiles) {
      const f = (cutting - q.delay) / TILE;
      if (f <= 0 || f >= 1) continue;
      const g = f < 0.45 ? out(f / 0.45) : 1 - inOut((f - 0.45) / 0.55);
      ctx!.fillStyle = q.hot ? VIOLET : INK;
      ctx!.fillRect(left + (q.x + (q.w * (1 - g)) / 2) * pitch, top + (q.y + (q.h * (1 - g)) / 2) * pitch, q.w * g * pitch, q.h * g * pitch);
    }
  }

  let clock = 0, last = 0, raf = 0, visible = false, running = false, told = -1;
  function tick(now: number) {
    raf = requestAnimationFrame(tick);
    clock += Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = clock % total;
    // the monogram's last tiles are still closing as the next round begins
    placeWords(t);
    drawLogo(clock >= total && t < 0.3 ? t + total - logoAt : t - logoAt);
    // tell the page once per scene, when it has settled
    let n = -1;
    still.forEach((s, i) => { if (t > s) n = Math.floor(clock / total) * still.length + i; });
    if (n > told) { told = n; opts.onScene?.(n); }
  }
  const sync = () => {
    cancelAnimationFrame(raf);
    if (visible && running && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); }
  };

  layout();
  let width = innerWidth;
  // phones fire resize when the address bar hides: only a new width needs a new layout
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; blank = false; layout(); } });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(canvas);

  return {
    start() { if (!running) { running = true; sync(); } },
  };
}
