// Packs the built site so it can be opened in Claude's side panel, to look at a change before it goes live.
// usage: npm run build && npm run panel ["what changed" [option.css ...]]   → .panel/
// Each option is a stylesheet laid over the site, with a button at the top of the panel to switch to it: for
// trying a few versions before one is built in. The file's name is the button's text. One that starts with
// "/* reload" also opens the home page again, for changes to how it appears; "/* intro" replays the intro.
// The panel serves plain files from an address of its own and blocks requests to other sites, so links and
// files become relative, styles and images go into the pages, and the robot's helper files come along.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist'), out = join(root, '.panel'), site = join(out, 'site');
const cache = join(root, 'node_modules/.cache/spline-runtime');
const RUNTIME = '2.0.57';
const NEEDED = ['process.wasm', 'bevel.wasm']; // what this scene asks for; a new scene may want more from the package
const MIME = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const BIGGEST = 1700; // px: wide enough for the panel, and keeps the pages light

const options = process.argv.slice(3).map((f) => ({ name: basename(f, '.css').replace(/-/g, ' '), css: readFileSync(f, 'utf8') }));

const file = (address) => join(dist, decodeURIComponent(address.split(/[?#]/)[0]));
const inlined = new Map();
const inline = (address) => {
  if (!inlined.has(address)) inlined.set(address, `data:${MIME[extname(address)]};base64,${readFileSync(file(address)).toString('base64')}`);
  return inlined.get(address);
};
// the largest version of an image that isn't larger than BIGGEST
const pick = (srcset) => {
  const all = srcset.split(',').map((s) => s.trim().split(/\s+/)).map(([address, w]) => ({ address, w: parseInt(w) || 0 })).sort((a, b) => a.w - b.w);
  return (all.filter((c) => c.w <= BIGGEST).at(-1) ?? all[0]).address;
};

rmSync(out, { recursive: true, force: true });
mkdirSync(join(site, 'js'), { recursive: true });
mkdirSync(join(site, 'robot'), { recursive: true });

// ---- scripts: plain names that stay the same from build to build
const scripts = readdirSync(join(dist, '_astro')).filter((f) => f.endsWith('.js'));
const plain = (f) => f.replace('.astro_astro_type_script_index_0_lang', '').replace(/\.[\w-]{8}\.js$/, '.js');
if (new Set(scripts.map(plain)).size !== scripts.length) throw new Error('two scripts share a name');
for (const f of scripts) {
  let code = readFileSync(join(dist, '_astro', f), 'utf8');
  for (const g of scripts) code = code.replaceAll(`./${g}`, `./${plain(g)}`).replaceAll(`_astro/${g}`, `js/${plain(g)}`);
  code = code
    .replace(/return"\/"\+(\w+)\}/g, (_m, v) => `return new URL("../"+${v},import.meta.url).href}`)
    .replace(/"\/_astro\/([\w-]+?)\.[\w-]{8}\.wasm"/g, '"../robot/$1.wasm"')
    .replace(/"https:\/\/(?:cdn\.spline\.design|unpkg\.com)\/@splinetool\/runtime@[\d.]+\/build(\/?)"/g, '(new URL("../robot$1",import.meta.url).href)')
    .replace(/`https:\/\/cdn\.spline\.design\/@splinetool\/runtime[^`]*(?:`[^`]*`[^`]*)?\/build\/hana-ui\.wasm`/g, '(new URL("../robot/hana-ui.wasm",import.meta.url).href)');
  if (/_astro\/|https:\/\/(?:unpkg\.com|cdn\.spline\.design)\/@splinetool/.test(code)) throw new Error(`${f} still loads something from its old address`);
  writeFileSync(join(site, 'js', plain(f)), code);
}

// ---- the robot: its scene (named .wasm because the panel serves few kinds of binary file), and the helper files the viewer otherwise fetches from Spline's servers
cpSync(join(dist, 'assets/nexbot.splinecode'), join(site, 'robot/scene.wasm'));
if (!existsSync(join(cache, 'package/build/process.wasm'))) {
  mkdirSync(cache, { recursive: true });
  const [{ filename }] = JSON.parse(execFileSync('npm', ['pack', `@splinetool/runtime@${RUNTIME}`, '--json'], { cwd: cache, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  execFileSync('tar', ['-xzf', filename, ...NEEDED.map((n) => `package/build/${n}`)], { cwd: cache });
}
for (const n of NEEDED) cpSync(join(cache, 'package/build', n), join(site, 'robot', n));

// ---- pages
const pages = readdirSync(dist, { recursive: true }).map(String).filter((f) => f.endsWith('.html') && f !== '404.html');
for (const page of pages) {
  const up = '../'.repeat(page.split('/').length - 1);
  const link = (address) => {
    const [, path, rest] = address.match(/^\/([^?#]*)(.*)$/);
    return `${up}${path ? `${path.replace(/\/$/, '')}/` : ''}index.html${rest}`;
  };
  const html = readFileSync(join(dist, page), 'utf8')
    .replace(/<link rel="(?:icon|apple-touch-icon|canonical|sitemap)"[^>]*>/g, '')
    .replace(/<link rel="stylesheet" href="([^"]+)"[^>]*>/g, (_m, f) => `<style>${readFileSync(file(f), 'utf8')}</style>`)
    .replace(/<source type="image\/avif"[^>]*>/g, '')
    .replace(/<(img|source)\b[^>]*>/g, (tag) => {
      const set = tag.match(/ srcset="([^"]+)"/)?.[1];
      const best = set ? pick(set) : tag.match(/ src="(\/[^"]+)"/)?.[1];
      if (!best) return tag;
      const bare = tag.replace(/ (?:srcset|sizes|src)="[^"]*"/g, '');
      return bare.replace(/^<(img|source)/, (m) => `${m} ${m === '<source' ? 'srcset' : 'src'}="${inline(best)}"`);
    })
    .replace(/<script type="module" src="\/_astro\/([^"]+)"/g, (_m, f) => `<script type="module" src="${up}js/${plain(f)}"`)
    .replace(/data-src="\/assets\/nexbot\.splinecode"/g, `data-src="${up}robot/scene.wasm"`)
    .replace(/ (href|data-case-study)="(\/[^"]*)"/g, (_m, attr, address) => ` ${attr}="${link(address)}"`)
    // fonts and pictures named by styles; .woff is only there for browsers without .woff2
    .replace(/,\s*url\(\/_astro\/[^)]+\.woff\)\s*format\(["']?woff["']?\)/g, '')
    .replace(/url\((\/_astro\/[^)]+)\)/g, (_m, f) => `url(${inline(f)})`)
    // the chosen option is there before the page first shows
    .replace('</head>', options.length ? '<style id="panel-option"></style><script>try { document.getElementById("panel-option").textContent = parent.optionCss(); } catch {}</script></head>' : '</head>');
  const left = html.match(/(?:src|href|srcset)="\/[^"]*"|url\(\/[^)]*\)/g);
  if (left) throw new Error(`${page} still points at ${left.slice(0, 3).join(', ')}`);
  mkdirSync(join(site, page, '..'), { recursive: true });
  writeFileSync(join(site, page), html);
}

// ---- the frame around it
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const what = process.argv[2] ?? git('log', '-1', '--format=%s');
writeFileSync(join(out, 'index.html'), readFileSync(join(root, 'scripts/panel.html'), 'utf8')
  .replace('"{{options}}"', () => JSON.stringify(options).replace(/</g, '\\u003c')).replaceAll('{{what}}', escape(what)).replaceAll('{{version}}', git('rev-parse', '--short', 'HEAD')));

const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
console.log(`.panel/: ${files.length} files, ${pages.length} pages`);
