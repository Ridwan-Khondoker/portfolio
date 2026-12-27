// The team globe: real land as dots, a marker per city, and flight paths from headquarters to every
// other location, at home and abroad. Drawn on a 2D canvas, and only while it is on screen.
import { landDots } from '../data/land';

type Vec = [number, number, number];
type Point = { x: number; y: number; z: number };
type City = { country: string; lat: number; lon: number; hub: boolean; hq: boolean; place?: string; beside?: boolean }; // headquarters' country has its places named

const RAD = Math.PI / 180;
const SIZE = 0.38; // the globe's radius, as a share of the canvas: leaves room for the paths and names
const LEGS = 120; // points along a flight path

const unit = (lat: number, lon: number): Vec => [
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// The shortest way over the surface between two places, lifted off it in the middle.
function flight(a: Vec, b: Vec): Vec[] {
  const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1));
  const lift = 0.03 + 0.13 * Math.min(1, angle / 2); // short hops stay low
  return Array.from({ length: LEGS + 1 }, (_, i) => {
    const t = i / LEGS;
    const ka = Math.sin((1 - t) * angle) / Math.sin(angle), kb = Math.sin(t * angle) / Math.sin(angle);
    const r = 1 + lift * Math.sin(Math.PI * t);
    return [(a[0] * ka + b[0] * kb) * r, (a[1] * ka + b[1] * kb) * r, (a[2] * ka + b[2] * kb) * r];
  });
}

export function initGlobe() {
  const canvas = document.getElementById('globe') as HTMLCanvasElement | null;
  const g = canvas?.getContext('2d');
  const stage = canvas?.parentElement;
  if (!canvas || !g || !stage) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;

  /* ---------- the places (src/data/team.ts, through the canvas's data-offices) ---------- */
  const all: City[] = JSON.parse(canvas.dataset.offices || '[]');
  // a second place right beside a hub (New York next to New Jersey) would only smudge its marker
  const cities = all
    .filter((c) => c.hub || c.beside || !all.some((h) => h.hub && Math.hypot(h.lat - c.lat, h.lon - c.lon) < 1))
    .map((c) => ({ ...c, at: unit(c.lat, c.lon), side: 1, rise: -1, shown: 0 }));
  const hq = cities.find((c) => c.hq);
  const hubs = cities.filter((c) => c.hub);
  const home = cities.filter((c) => c.country === hq?.country); // headquarters and its own country's locations
  // Neighbouring countries' names fan out from the middle of their group (to its left or right,
  // above or below), so they keep clear of each other however the globe is turned.
  for (const c of hubs) {
    const near = hubs.filter((o) => Math.hypot(o.lat - c.lat, o.lon - c.lon) < 60);
    if (near.length < 2) continue;
    const mean = (k: 'lat' | 'lon') => near.reduce((s, o) => s + o[k], 0) / near.length;
    c.side = c.lon < mean('lon') ? -1 : 1;
    c.rise = c.lat < mean('lat') ? 1 : -1;
  }
  const routes = hq ? cities.filter((c) => c !== hq).map((c) => ({ to: c, path: flight(hq.at, c.at) })) : [];
  const land = landDots().map(([lat, lon]) => unit(lat, lon));
  const grid: Vec[][] = [];
  for (let lat = -60; lat <= 60; lat += 30) grid.push(Array.from({ length: 91 }, (_, i) => unit(lat, i * 4)));
  for (let lon = 0; lon < 360; lon += 30) grid.push(Array.from({ length: 45 }, (_, i) => unit(-88 + i * 4, lon)));

  /* ---------- size ---------- */
  let W = 0, H = 0, R = 0;
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth;
    H = stage.clientHeight;
    R = Math.min(W, H) * SIZE;
    // a place right beside headquarters is set to its east, far enough to be seen at any size
    for (const c of cities) {
      if (!hq || !c.beside || !R) continue;
      c.at = unit(hq.lat, hq.lon + Math.max(12, R / 16) / R / Math.cos(hq.lat * RAD) / RAD);
      const route = routes.find((r) => r.to === c);
      if (route) route.path = flight(hq.at, c.at);
    }
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    settle();
  };

  /* ---------- motion (same model as the /technologies sphere) ----------
     A slow idle spin with a breathing tilt, a lean toward the pointer, drag and flick with
     momentum, and an eased turn to the country pointed at in the list. */
  const TILT = 0.3; // seen from a little above: every office is north of the equator
  const SPIN = reduce ? 0 : 8; // degrees per second
  // it opens on headquarters' country, then turns on across the Pacific to the other offices
  const FACING = home.length ? -(Math.min(...home.map((c) => c.lon)) + Math.max(...home.map((c) => c.lon))) / 2 : 0;
  let rot = FACING;
  let tilt = TILT, yaw = SPIN;
  let hovering = false, dragging = false;
  let focus: { country: string; lon: number } | null = null;
  let lean = { x: 0, y: 0 }; // pointer offset from the centre, -1..1
  let clock = 0, last = performance.now(), dt = 0;

  const advance = () => {
    const now = performance.now();
    dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    clock += dt;
    if (focus) {
      // the shortest way round to the country, then hold it there
      const turn = ((((-focus.lon - rot + 180) % 360) + 360) % 360) - 180;
      rot += reduce ? turn : turn * Math.min(1, dt * 5);
      yaw = 0;
    } else if (!dragging) {
      yaw += ((hovering && !reduce ? SPIN + lean.x * 40 : SPIN) - yaw) * Math.min(1, dt * 1.6);
      rot += yaw * dt;
    }
    if (!dragging && !reduce) {
      const to = TILT + Math.sin(clock * 0.8) * 0.05 + (hovering && !focus ? lean.y * 0.35 : 0);
      tilt += (to - tilt) * Math.min(1, dt * 2.2);
    }
  };

  /* ---------- drawing ---------- */
  let sr = 0, cr = 1, st = 0, ct = 1; // this frame's turn and tilt
  const aim = (turn: number, lean: number) => { sr = Math.sin(turn * RAD); cr = Math.cos(turn * RAD); st = Math.sin(lean); ct = Math.cos(lean); };
  const project = ([x, y, z]: Vec): Point => {
    const x1 = x * cr + z * sr, z1 = z * cr - x * sr;
    return { x: W / 2 + x1 * R, y: H / 2 - (y * ct - z1 * st) * R, z: y * st + z1 * ct };
  };
  // a point above the surface is hidden only while the globe itself is in front of it
  const seen = (p: Point) => p.z >= 0 || Math.hypot(p.x - W / 2, p.y - H / 2) > R;
  const trace = (points: Point[], visible: (p: Point) => boolean) => {
    g.beginPath();
    let open = false;
    for (const p of points) {
      if (!visible(p)) open = false;
      else if (open) g.lineTo(p.x, p.y);
      else { g.moveTo(p.x, p.y); open = true; }
    }
    g.stroke();
  };
  const dot = (p: Point, r: number, colour: string, glow = 0) => {
    g.beginPath();
    g.arc(p.x, p.y, r, 0, 7);
    g.fillStyle = `rgb(${colour})`;
    g.shadowColor = `rgb(${colour})`;
    g.shadowBlur = glow;
    g.fill();
    g.shadowBlur = 0;
  };

  /* ---------- names ---------- */
  type Box = { l: number; r: number; t: number; b: number };
  const NAME = '500 13px "Chakra Petch", system-ui, sans-serif';
  let PLACE = ''; // a step smaller on a small globe (set below, with the size)
  const wide = (text: string, font: string) => { g.font = font; return g.measureText(text).width; };
  const touch = (a: Box, b: Box, gap: number) => a.l < b.r + gap && a.r > b.l - gap && a.t < b.b && a.b > b.t;

  // A country's name beside its marker. Headquarters has a second line, naming the place.
  const nameOf = (c: (typeof cities)[number]) => {
    const p = project(c.at);
    const place = c.hq && c.place ? `${c.place} HQ` : '';
    const extra = place ? 16 : 0;
    const w = Math.max(place ? wide(place, PLACE) : 0, wide(c.country, NAME));
    // it starts beyond the country's own cities, and stands taller above than below
    const reach = Math.max(15, ...cities.filter((o) => o.country === c.country).map((o) => (project(o.at).x - p.x) * c.side + 13));
    const x = clamp(c.side > 0 ? p.x + reach : p.x - reach - w, 4, W - 4 - w);
    const y = p.y + (c.rise < 0 ? -32 - extra : 20);
    return { p, place, extra, x, y, box: { l: x, r: x + w, t: y - 8, b: y + 8 + extra } };
  };

  // The other places in headquarters' country carry their names beside their markers: each in the first
  // spot, starting on the side away from headquarters, that is clear of every marker and name while the
  // globe faces them. It keeps that spot as the globe turns. With no clear spot (a small screen) the
  // name is left to the list.
  const spots = new Map<(typeof cities)[number], { x: number; y: number; w: number }>();
  const settle = () => {
    spots.clear();
    if (!hq || !W) return;
    PLACE = `500 ${R < 150 ? 11 : 12}px "Chakra Petch", system-ui, sans-serif`;
    aim(FACING, TILT);
    const from = project(hq.at);
    const full: Box[] = home.map((c) => { const p = project(c.at); return { l: p.x - 5, r: p.x + 5, t: p.y - 5, b: p.y + 5 }; });
    full.push(nameOf(hq).box);
    for (const c of home) {
      if (c === hq || !c.place) continue;
      const p = project(c.at), w = wide(c.place, PLACE);
      const left = { x: -10 - w, y: 0 }, right = { x: 10, y: 0 }, above = { x: -w / 2, y: -15 }, below = { x: -w / 2, y: 15 };
      const across = p.x < from.x ? [left, right] : [right, left], down = p.y > from.y ? [below, above] : [above, below];
      const order = Math.abs(p.x - from.x) > Math.abs(p.y - from.y) ? [across[0], ...down, across[1]] : [down[0], ...across, down[1]];
      for (const s of order) {
        const box = { l: p.x + s.x, r: p.x + s.x + w, t: p.y + s.y - 7, b: p.y + s.y + 7 };
        if (box.l < 4 || box.r > W - 4 || full.some((f) => touch(box, f, 2))) continue;
        spots.set(c, { ...s, w });
        full.push(box);
        break;
      }
    }
  };

  const draw = () => {
    advance();
    aim(rot, tilt);
    // the section above or below can turn the page light while part of the globe is still in view
    const light = root.dataset.theme === 'light';
    const violet = light ? '138,0,230' : '176,38,255';
    const gold = light ? '176,130,0' : '255,196,0';
    const soft = light ? '114,0,191' : '217,140,255';
    const ink = light ? '11,7,18' : '243,236,252';
    const paper = light ? '244,241,248' : '0,0,0';
    g.clearRect(0, 0, W, H);

    // meridians, parallels and the rim
    g.lineWidth = 1;
    g.strokeStyle = `rgba(${violet},.13)`;
    for (const line of grid) trace(line.map(project), (p) => p.z > 0);
    g.beginPath();
    g.arc(W / 2, H / 2, R, 0, 7);
    g.strokeStyle = `rgba(${violet},${(reduce ? 0.5 : 0.48 + Math.sin(clock * 1.3) * 0.1).toFixed(3)})`;
    g.stroke();

    // land, brighter towards the viewer; drawn in a few brightness steps, one fill each
    const SHADES = 6;
    const shades: number[][] = Array.from({ length: SHADES }, () => []);
    for (const [x, y, z] of land) {
      const z1 = z * cr - x * sr, z2 = y * st + z1 * ct;
      if (z2 > 0.02) shades[Math.min(SHADES - 1, Math.floor(z2 * SHADES))].push(W / 2 + (x * cr + z * sr) * R, H / 2 - (y * ct - z1 * st) * R);
    }
    // a hair-long stroke with round ends makes a dot, far cheaper than a circle each (browsers may
    // skip strokes of no length at all)
    g.lineCap = 'round';
    g.lineWidth = 2 * clamp(R / 200, 0.75, 1.2);
    shades.forEach((at, i) => {
      g.beginPath();
      for (let k = 0; k < at.length; k += 2) { g.moveTo(at[k], at[k + 1]); g.lineTo(at[k] + 0.01, at[k + 1]); }
      g.strokeStyle = `rgba(${soft},${(0.24 + (i / (SHADES - 1)) * 0.5).toFixed(2)})`;
      g.stroke();
    });
    g.lineCap = 'butt';

    // Flight paths: a dashed line that flows outward, with a light travelling along each one
    // (staggered). Plain still lines for reduced motion.
    routes.forEach(({ to, path }, i) => {
      const points = path.map(project);
      const quiet = focus && !focusIs(to);
      g.lineWidth = 1;
      g.strokeStyle = `rgba(${gold},${quiet ? 0.14 : to.hub || home.includes(to) ? 0.5 : 0.3})`;
      if (reduce) return trace(points, seen);
      g.setLineDash([3, 5]);
      g.lineDashOffset = -clock * 18;
      trace(points, seen);
      g.setLineDash([]);
      if (quiet) return;

      const TAIL = 0.2;
      const head = (clock * 0.3 + i * 0.23) % 1.35;
      const from = Math.max(1, Math.ceil((head - TAIL) * LEGS)), upTo = Math.min(LEGS, Math.floor(head * LEGS));
      for (let s = from; s <= upTo; s++) {
        const a = points[s - 1], b = points[s];
        if (!seen(a) || !seen(b)) continue;
        const k = clamp((s / LEGS - (head - TAIL)) / TAIL, 0, 1);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.strokeStyle = `rgba(${gold},${(k * 0.95).toFixed(3)})`;
        g.lineWidth = 1 + k * 1.2;
        g.stroke();
      }
      if (head <= 1 && seen(points[upTo])) dot(points[upTo], 2, gold, 10);
    });

    // markers
    cities.forEach((c, i) => {
      const p = project(c.at);
      if (p.z <= 0.02) return;
      const colour = c.hq ? gold : violet;
      const main = c.hub || home.includes(c);
      if (!main) return dot(p, 2, colour, 8);
      if (!reduce) {
        const pulse = (clock * 1.1 + i * 0.3) % 1;
        g.beginPath();
        g.arc(p.x, p.y, 3 + pulse * (c.hq ? 15 : c.hub ? 11 : 7), 0, 7);
        g.strokeStyle = `rgba(${colour},${(0.5 * (1 - pulse)).toFixed(3)})`;
        g.lineWidth = 1;
        g.stroke();
      }
      dot(p, c.hq ? 4.4 : c.hub ? 3.4 : 2.8, colour, 14);
    });

    // Names, the one pointed at first; one that would still run into another gives way
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const taken: Box[] = [];
    // the page's colour behind the letters keeps the land from running through them
    const write = (text: string, x: number, y: number, fill: string, shown: number) => {
      g.strokeStyle = `rgba(${paper},${(shown * 0.9).toFixed(3)})`;
      g.lineWidth = 5;
      g.strokeText(text, x, y);
      g.fillStyle = `rgba(${fill},${(shown * 0.95).toFixed(3)})`;
      g.fillText(text, x, y);
    };
    // fades a name in or out; it goes as its country turns towards the edge, and dims while another is pointed at
    const show = (c: (typeof cities)[number], z: number, box: Box, gap: number, room = 1) => {
      const goal = taken.some((t) => touch(box, t, gap)) ? 0 : clamp((z - 0.1) / 0.2, 0, 1) * room * (focus && !focusIs(c) ? 0.45 : 1);
      if (goal > 0) taken.push(box);
      c.shown += (goal - c.shown) * (reduce ? 1 : Math.min(1, dt * 9));
      return c.shown >= 0.02 && z > 0;
    };
    for (const c of [...hubs].sort((a, b) => Number(focusIs(b)) - Number(focusIs(a)))) {
      const { p, place, extra, x, y, box } = nameOf(c);
      if (!show(c, p.z, box, 8)) continue;
      // a short lead from the marker to the near end of its name
      g.beginPath();
      g.moveTo(p.x + c.side * 4, p.y + c.rise * 5);
      g.lineTo(clamp(p.x + c.side * 11, x - 4, box.r + 4), c.rise < 0 ? y + extra + 3 : y - 3);
      g.strokeStyle = `rgba(${c.hq ? gold : violet},${(c.shown * 0.8).toFixed(3)})`;
      g.lineWidth = 1;
      g.stroke();
      g.font = NAME;
      write(c.country, x, y, ink, c.shown);
      g.font = PLACE;
      if (place) write(place, x, y + extra, gold, c.shown);
    }
    g.font = PLACE;
    for (const [c, s] of spots) {
      const p = project(c.at), x = p.x + s.x, y = p.y + s.y;
      const room = clamp((Math.min(x, W - x - s.w) - 1) / 3, 0, 1); // gone before it reaches the edge
      if (room && show(c, p.z, { l: x, r: x + s.w, t: y - 7, b: y + 7 }, 2, room)) write(c.place!, x, y, ink, c.shown * 0.9);
    }

    if (visible) requestAnimationFrame(draw);
    else running = false;
  };
  const focusIs = (c: City) => focus?.country === c.country;

  let visible = false, running = false;
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    if (visible && !running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(draw);
    }
  }).observe(canvas);
  size();
  document.fonts?.ready.then(settle); // names measure differently once their font is in
  new ResizeObserver(size).observe(stage);

  /* ---------- pointer: lean, drag to spin, flick for momentum, click for a kick ---------- */
  let px = 0, py = 0, at = 0, moved = 0;
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    lean = { x: ((e.clientX - r.left) / r.width - 0.5) * 2, y: ((e.clientY - r.top) / r.height - 0.5) * -2 };
    hovering = e.pointerType === 'mouse';
    if (!dragging) return;
    const now = performance.now();
    const dx = e.clientX - px, dy = e.clientY - py;
    moved += Math.abs(dx) + Math.abs(dy);
    const turned = dx / R / RAD;
    rot += turned;
    yaw = turned / Math.max((now - at) / 1000, 0.008);
    tilt = clamp(tilt + dy / R, -0.6, 1);
    px = e.clientX; py = e.clientY; at = now;
  });
  stage.addEventListener('pointerleave', () => { hovering = false; });
  stage.addEventListener('pointerdown', (e) => {
    dragging = true; moved = 0; focus = null;
    px = e.clientX; py = e.clientY; at = performance.now();
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  });
  const release = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('dragging');
    if (moved < 4 && !reduce) {
      const r = stage.getBoundingClientRect();
      yaw += ((e.clientX - r.left) / r.width - 0.5) * 240; // a click: a kick away from the pointer's side
    }
    yaw = reduce ? 0 : clamp(yaw, -360, 360);
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);

  /* ---------- the list: pointing at a country turns the globe to it ---------- */
  document.querySelectorAll<HTMLElement>('.offices li').forEach((li) => {
    const country = li.dataset.country ?? '', lon = Number(li.dataset.lon);
    const on = () => { focus = { country, lon }; };
    const off = () => { if (focus?.country === country) { focus = null; yaw = 0; } };
    li.addEventListener('mouseenter', on);
    li.addEventListener('focus', on);
    li.addEventListener('mouseleave', off);
    li.addEventListener('blur', off);
  });
}
