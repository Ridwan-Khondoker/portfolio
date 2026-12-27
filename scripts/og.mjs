// Renders the link-preview card (public/og.jpg, 1200×630): the image WhatsApp, LinkedIn, Slack
// and others show when the site's address is shared. Built from the site's own fonts, logo and
// the two half-busts, so re-run it after the branding or those photos change.
// Usage: npm run og
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const data = (file, type) => `data:${type};base64,${readFileSync(path.join(root, file)).toString('base64')}`;
const font = (pkg, file) => data(`node_modules/@fontsource/${pkg}/files/${file}`, 'font/woff2');
const bust = (side) => {
  const dir = path.join(root, 'src/assets/portrait');
  const file = readdirSync(dir).find((f) => f.startsWith(`face-${side}.`));
  if (!file) throw new Error(`src/assets/portrait/face-${side}.* is missing`);
  return data(`src/assets/portrait/${file}`, `image/${path.extname(file).slice(1).replace('jpg', 'jpeg')}`);
};
// The monogram's paths, read from the site's own data so the card always matches the header logo.
const logo = [...readFileSync(path.join(root, 'src/data/logo.ts'), 'utf8').matchAll(/'(M[^']+)'/g)]
  .map((m) => `<path d="${m[1]}"/>`).join('');

const html = `<!doctype html><meta charset="utf-8"><style>
  @font-face { font-family: Mona; font-weight: 200 900; font-stretch: 75% 125%; src: url(${data('node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-standard-normal.woff2', 'font/woff2')}); }
  @font-face { font-family: Chakra; font-weight: 600; src: url(${font('chakra-petch', 'chakra-petch-latin-600-normal.woff2')}); }
  @font-face { font-family: Mono; font-weight: 400; src: url(${font('jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2')}); }
  * { margin: 0; box-sizing: border-box; }
  body { width: 1200px; height: 630px; position: relative; overflow: hidden; background: #000; color: #f3ecfc; }
  /* the BUILD / PROJECTS split: black with the robot half, paper-white with Ridwan's half */
  .paper { position: absolute; inset: 0 0 0 auto; width: 290px; background: #f4f1f8; }
  .bust { position: absolute; bottom: 0; height: 520px; }
  .robot { right: 290px; }
  .me { left: 910px; }
  .copy { position: absolute; inset: 56px auto 52px 64px; display: flex; flex-direction: column; justify-content: space-between; }
  svg { align-self: flex-start; width: 62px; height: 40px; color: #b026ff; }
  .hello { font: 400 22px/1 Mono; color: #d98cff; margin-bottom: 18px; }
  h1 { font: 800 80px/1.02 Mona; font-stretch: 125%; letter-spacing: -.03em; }
  .roles { margin-top: 26px; font: 600 30px/1.2 Chakra; }
  .roles i { font-style: normal; color: #b026ff; padding: 0 .2em; }
  .site { font: 400 20px/1 Mono; color: #a99fbb; }
</style>
<div class="paper"></div>
<img class="bust robot" src="${bust('build')}">
<img class="bust me" src="${bust('projects')}">
<div class="copy">
  <svg viewBox="-1 0 1000 641" fill="currentColor">${logo}</svg>
  <div>
    <p class="hello">Hello, I'm</p>
    <h1>Ridwan<br>Khondoker</h1>
    <p class="roles">Software engineer <i>/</i> Project manager</p>
  </div>
  <p class="site">ridwankhondoker.dev</p>
</div>`;

// Uses the Chromium that Playwright finds installed; set CHROME_PATH to use another browser.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const png = await page.screenshot();
await browser.close();
await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toFile(path.join(root, 'public/og.jpg'));
console.log('wrote public/og.jpg');
