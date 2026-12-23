// Screenshots every project with a URL (desktop + mobile) into src/assets/shots as WebP.
// Usage: npm run capture              -> all projects
//        npm run capture -- stax-army -> only the named slugs
//        npm run capture -- --long    -> the long page captures the preview cards scroll through
//                                        (<slug>-desktop-long.webp, <slug>-mobile-long.webp): clients
//                                        that already have a shot, and the projects in development
//        npm run capture -- --long pouchhe-dao -> long captures of the named slugs only
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { readdir, readFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { X509Certificate, createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'src/assets/shots');
const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const long = flags.includes('--long');

// Pre-installed Chromium in the cloud sandbox; set CHROME_PATH to use another browser.
const exe = process.env.CHROME_PATH ?? ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find(existsSync);

async function targets() {
  const list = [];
  const clientsDir = path.join(root, 'src/content/clients');
  for (const f of await readdir(clientsDir)) {
    const d = JSON.parse(await readFile(path.join(clientsDir, f), 'utf8'));
    if (d.url) list.push({ slug: f.replace(/\.json$/, ''), url: d.url });
  }
  // long captures: clients that already have a shot (a client without one is left out on purpose)
  // and every project in development
  if (long) {
    const building = [];
    const buildingDir = path.join(root, 'src/content/building');
    for (const f of await readdir(buildingDir)) {
      const d = JSON.parse(await readFile(path.join(buildingDir, f), 'utf8'));
      if (d.url) building.push({ slug: f.replace(/\.json$/, ''), url: d.url, still: d.stillCapture === true });
    }
    return only.length
      ? [...list, ...building].filter((t) => only.includes(t.slug))
      : [...list.filter((t) => existsSync(path.join(out, `${t.slug}-desktop.webp`))), ...building];
  }
  const devDir = path.join(root, 'src/content/dev');
  for (const f of await readdir(devDir)) {
    const src = await readFile(path.join(devDir, f), 'utf8');
    const url = src.match(/^url:\s*(\S+)/m)?.[1];
    const shot = src.match(/^shot:\s*(\S+)/m)?.[1];
    if (url && shot) list.push({ slug: shot, url });
  }
  return only.length ? list.filter((t) => only.includes(t.slug)) : list;
}

const views = long
  ? [
      // `screens` caps how far down the page the capture goes
      { name: 'desktop-long', width: 1440, height: 900, mobile: false, out: 1280, screens: 5 },
      { name: 'mobile-long', width: 390, height: 844, mobile: true, out: 480, screens: 4 },
    ]
  : [
      { name: 'desktop', width: 1440, height: 900, mobile: false, out: 1600 },
      { name: 'mobile', width: 390, height: 844, mobile: true, out: 780 },
    ];

// A long capture is stitched from one screenful at a time, so content that appears on scroll and
// lazy images are in place. From the second screen on, headers and widgets pinned to the window
// are hidden; otherwise they would repeat down the page.
async function longShot(page, v, failedFrames) {
  const scale = 2;
  const docH = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body.scrollHeight));
  const total = Math.min(docH, v.height * v.screens);
  const tiles = [];
  for (let y = 0; y < total; y += v.height) {
    await page.evaluate((yy) => window.scrollTo(0, yy), Math.min(y, total - v.height));
    await page.waitForTimeout(1400);
    if (y > 0) {
      await page.evaluate((vh) => {
        for (const el of document.querySelectorAll('body *')) {
          const pos = getComputedStyle(el).position;
          if (pos !== 'fixed' && pos !== 'sticky') continue;
          const r = el.getBoundingClientRect();
          if (pos === 'fixed' ? r.height < vh * 0.5 : r.top <= 4 && r.height < 220) {
            el.style.setProperty('transition', 'none', 'important'); // a transition would delay the hide
            el.style.setProperty('opacity', '0', 'important'); // also covers children that set their own visibility
            el.style.setProperty('visibility', 'hidden', 'important');
          }
        }
      }, v.height);
      await page.waitForTimeout(200);
    }
    const top = await page.evaluate(() => Math.round(window.scrollY));
    tiles.push({ input: await page.screenshot({ type: 'png' }), left: 0, top: top * scale });
  }
  // An image or embed that failed to load would show as a broken box: end the capture just above
  // the first one.
  const broken = await page.evaluate((frames) => {
    let top = Infinity;
    for (const el of document.querySelectorAll('img, iframe')) {
      const failed = el.tagName === 'IMG' ? el.complete && el.naturalWidth === 0 && el.getAttribute('src') : frames.includes(el.src);
      if (!failed) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) top = Math.min(top, r.top + window.scrollY);
    }
    return top === Infinity ? null : Math.floor(top);
  }, [...failedFrames]);
  const keep = broken !== null && broken - 32 > v.height ? Math.min(total, broken - 32) : total;
  const sheet = await sharp({ create: { width: v.width * scale, height: total * scale, channels: 3, background: '#ffffff' } })
    .composite(tiles).png().toBuffer();
  return sharp(sheet).extract({ left: 0, top: 0, width: v.width * scale, height: keep * scale }).resize({ width: v.out }).webp({ quality: 80 });
}

// In the cloud sandbox HTTPS is re-terminated by a proxy whose CA Chromium doesn't read from the
// system store. Trust exactly that CA (by its key hash) — verification stays on for everything else.
const proxyCa = '/root/.ccr/agent-proxy-ca.crt';
const args = [];
if (existsSync(proxyCa)) {
  const der = new X509Certificate(readFileSync(proxyCa)).publicKey.export({ type: 'spki', format: 'der' });
  args.push(`--ignore-certificate-errors-spki-list=${createHash('sha256').update(der).digest('base64')}`);
}

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, args });
let ok = 0, failed = [];
for (const t of await targets()) {
  for (const v of views) {
    const ctx = await browser.newContext({
      viewport: { width: v.width, height: v.height }, deviceScaleFactor: 2, isMobile: v.mobile, hasTouch: v.mobile,
      // long captures keep motion on: some sites only show scroll-revealed content when it is. A project
      // with `stillCapture` is taken still: its scroll effects would leave a seam where the screens meet.
      reducedMotion: v.screens && !t.still ? 'no-preference' : 'reduce',
    });
    const page = await ctx.newPage();
    const failedFrames = new Set();
    page.on('requestfailed', (r) => { if (r.isNavigationRequest() && r.frame() !== page.mainFrame()) failedFrames.add(r.url()); });
    try {
      await page.goto(t.url, { waitUntil: 'load', timeout: 45000 });
      await page.waitForTimeout(2500); // let hero media and fonts settle
      // a cookie notice would sit over the shot: accept it if the site shows one
      const consent = page.getByText(/^\s*(accept|accept all|accept cookies|got it|i agree)\s*$/i).first();
      if (await consent.isVisible().catch(() => false)) {
        await consent.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(800);
      }
      const img = v.screens
        ? await longShot(page, v, failedFrames)
        : sharp(await page.screenshot({ type: 'png' })).resize({ width: v.out }).webp({ quality: 78 });
      await img.toFile(path.join(out, `${t.slug}-${v.name}.webp`));
      ok++;
      console.log(`ok   ${t.slug}-${v.name}`);
    } catch (e) {
      failed.push(`${t.slug}-${v.name}`);
      console.log(`fail ${t.slug}-${v.name}: ${String(e.message).split('\n')[0]}`);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`\n${ok} saved, ${failed.length} failed${failed.length ? ': ' + failed.join(', ') : ''}`);
