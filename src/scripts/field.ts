// Hero background: a dot grid drifting in a slow wave, and behind the robot a current of finer
// dots: three strands that travel across the page, part and meet again. The pointer scatters both
// and they re-form. The two draw on separate canvases, so the current can pass behind the robot.
// Canvas 2D, drawn only while on screen; a single still frame for reduced motion.
import { SHADES, chance, clamp, smooth, wave } from './flow';

const HOT = [176, 38, 255] as const;       // near the pointer the grid warms to violet
const STRANDS = 3;
const SPEED = 24;                          // how fast the current runs (px/s)
const LOOSE = 0.2;                         // the share of its dots that stray from their strand

type Dot = { x: number; y: number; ox: number; oy: number; heat: number; seed: number };   // ox, oy: how far the pointer has pushed it
type Drop = Dot & { strand: number; off: number; speed: number; size: number };            // a dot in the current; off: how far from the middle of its strand

type Options = {
  /** Resting colour of the grid (RGB); defaults to ink for light pages. */
  dot?: readonly [number, number, number];
  /** The current: the canvas it draws on, and the element it runs past (the robot). */
  current?: { canvas: HTMLCanvasElement; beside: HTMLElement };
};

export function initField(canvas: HTMLCanvasElement, { dot: rest = [11, 7, 18], current }: Options = {}) {
  const ctx = canvas.getContext('2d');
  const behind = current?.canvas.getContext('2d') ?? null;
  if (!ctx) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let W = 0, H = 0, cell = 40;
  let dots: Dot[] = [], drops: Drop[] = [];
  let top = 0, tall = 830, unit = 1440;    // where the current runs, and the height and width its bends are measured by
  let clock = 0;
  const pointer = { x: -9999, y: -9999, active: false };

  function layout() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    for (const [c, x] of [[canvas, ctx], [current?.canvas, behind]] as const) {
      if (!c || !x) continue;
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    cell = W < 700 ? 30 : 40;
    dots = [];
    // seed: per-dot twist so a scatter looks broken up rather than a clean ring
    for (let y = 0; y <= Math.ceil(H / cell); y++) for (let x = 0; x <= Math.ceil(W / cell); x++) dots.push({ x: x * cell, y: y * cell, ox: 0, oy: 0, heat: 0, seed: Math.random() * 2 - 1 });

    if (!current) return;
    top = current.beside.getBoundingClientRect().top - r.top; tall = current.beside.offsetHeight;
    unit = clamp(W, 760, 1600);
    drops = Array.from({ length: Math.round((W * tall) / 370) }, (_, i) => {
      const loose = chance(i, 4) < LOOSE ? 1.9 : 1;
      return {
        x: chance(i, 1) * (W + 80), y: 0, ox: 0, oy: 0, heat: 0, seed: chance(i, 2) * 2 - 1,
        strand: i % STRANDS, off: (chance(i, 3) + chance(i, 5) - 1) * 1.75 * loose, speed: 0.6 + 0.8 * chance(i, 6), size: 0.6 + 0.8 * chance(i, 7),
      };
    });
  }

  /** The pointer pushes a dot away (fast out, slow back), so the pattern visibly breaks up and re-forms. */
  function scatter(d: Dot, px: number, py: number) {
    const R = W < 700 ? 100 : 160;
    let tx = 0, ty = 0, heat = 0;
    if (pointer.active) {
      const dx = px - pointer.x, dy = py - pointer.y, dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < R && dist > 0.01) {
        const f = 1 - dist / R, ang = Math.atan2(dy, dx) + d.seed * 0.9, push = f * f * 30 * (0.7 + Math.abs(d.seed) * 0.6);
        tx = Math.cos(ang) * push; ty = Math.sin(ang) * push; heat = f;
      }
    }
    if (!heat && d.heat < 0.004) { d.ox = d.oy = d.heat = 0; return; }   // at rest, like most of them
    const out = Math.hypot(tx, ty) > Math.hypot(d.ox, d.oy), k = out ? 0.28 : 0.045;
    d.ox += (tx - d.ox) * k; d.oy += (ty - d.oy) * k; d.heat += (heat - d.heat) * (out ? 0.25 : 0.06);
  }

  function drawGrid() {
    ctx!.clearRect(0, 0, W, H);
    const amp = reduce ? 0 : Math.min(cell * 0.12, 5), calm = new Path2D();   // the dots at rest, painted in one go
    for (const d of dots) {
      const a = Math.sin(d.x * 0.006 + clock * 0.6) + Math.cos(d.y * 0.007 - clock * 0.45);
      const px = d.x + Math.cos(a * 1.6) * amp, py = d.y + Math.sin(a * 1.6) * amp;
      scatter(d, px, py);
      if (!d.heat) { calm.moveTo(px + 1.1, py); calm.arc(px, py, 1.1, 0, Math.PI * 2); continue; }
      const c = rest.map((v, i) => Math.round(v + (HOT[i] - v) * d.heat));
      ctx!.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.55 + d.heat * 0.45})`;
      ctx!.beginPath();
      ctx!.arc(px + d.ox, py + d.oy, 1.1 + d.heat * 1.6, 0, Math.PI * 2);
      ctx!.fill();
    }
    ctx!.fillStyle = `rgba(${rest.join()},0.55)`;
    ctx!.fill(calm);
  }

  function drawCurrent() {
    if (!behind) return;
    behind.clearRect(0, 0, W, H);
    const paths: (Path2D | undefined)[] = [], t = clock;
    for (const d of drops) {
      const x = ((d.x + SPEED * d.speed * t) % (W + 80)) - 40, u = x / unit, n = d.strand;
      // where the strand runs here, how wide it is, and how strongly it flows
      const middle = 0.36 + 0.13 * wave(0.55 * u - 0.045 * t) + 0.05 * wave(1.3 * u + 0.06 * t + 0.2) + (n - 1) * (0.075 + 0.075 * wave(0.7 * u - 0.05 * t + 0.35)) + 0.022 * wave(2.6 * u - 0.09 * t + n * 0.37);
      const wide = 0.03 + 0.016 * wave(1.1 * u - 0.08 * t + n * 0.31), run = 0.68 + 0.32 * wave(1.4 * u - 0.17 * t + n * 0.29);
      const y = top + tall * (middle + wide * d.off + 0.007 * wave(2.1 * u + 0.12 * t + d.seed));
      // it stays clear of the text above, and is gone before the hero ends
      const k = smooth(clamp(Math.exp(-d.off * d.off) * run)) * smooth(clamp((H - y) / 120)) * smooth(clamp((y - top - tall * 0.08) / 80));
      if (y > H || (k < 0.02 && !d.heat)) continue;
      scatter(d, x, y);
      const r = (0.45 + 1.4 * k + 0.6 * d.heat) * d.size;
      const path = (paths[Math.round(7 * clamp(k + d.heat))] ??= new Path2D()), px = x + d.ox, py = y + d.oy;
      // the finest are too small to look round, and squares are quicker
      if (r < 0.75) path.rect(px - r * 0.88, py - r * 0.88, r * 1.76, r * 1.76);
      else { path.moveTo(px + r, py); path.arc(px, py, r, 0, Math.PI * 2); }
    }
    // the middle of a strand is violet and clear, its edges dark and faint
    paths.forEach((path, i) => { if (path) { behind.globalAlpha = 0.3 + 0.08 * i; behind.fillStyle = SHADES[Math.min(7, Math.round(i * 1.5))]; behind.fill(path); } });
    behind.globalAlpha = 1;
  }
  const draw = () => { drawGrid(); drawCurrent(); };

  let last = 0, visible = false, running = false;
  function frame(now: number) {
    clock += Math.min((now - last) / 1000, 0.05);
    last = now;
    draw();
    if (visible) requestAnimationFrame(frame); else running = false;
  }
  function start() {
    if (reduce) { draw(); return; }
    if (running) return;
    running = true; last = performance.now(); requestAnimationFrame(frame);
  }

  layout();
  draw();
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }).observe(canvas);
  new ResizeObserver(() => { layout(); if (reduce || !running) draw(); }).observe(canvas);

  if (!reduce) {
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top; pointer.active = true;
    };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerdown', move, { passive: true });
    document.addEventListener('pointerleave', () => { pointer.active = false; });
    window.addEventListener('blur', () => { pointer.active = false; });
  }
}
