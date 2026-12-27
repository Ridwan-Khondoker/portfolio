import { getLenis } from './motion/core';

// The project library on /work: search, type and technology filters, grid and list views, a page of
// cards at a time, and the side panel. The cards in the page are the data. What is chosen lives in the
// address (/work?type=stores&tech=…&q=…&view=list, and #project-id while the panel is open), so a view
// can be linked to, and coming back to the page finds it as it was left.
interface Item { el: HTMLLIElement; tile: HTMLAnchorElement; detail: HTMLElement | null; kinds: string[]; stack: string[]; text: string }

export function initLibrary() {
  const root = document.querySelector<HTMLElement>('[data-library]');
  if (!root) return;
  const $ = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-${name}]`)!;
  const top = $('library-top'), tools = $('library-tools'), chips = $('library-chips'), peek = $('library-peek');
  const search = $<HTMLInputElement>('library-search'), tech = $<HTMLSelectElement>('library-tech');
  const count = $('library-count'), none = $('library-none'), more = $('library-more'), load = $('library-load');
  const panel = $<HTMLDialogElement>('library-panel'), body = $('panel-body');
  const kindButtons = [...chips.querySelectorAll<HTMLButtonElement>('[data-kind]')];
  const viewButtons = [...root.querySelectorAll<HTMLButtonElement>('[data-set-view]')];
  const PAGE = Number(root.dataset.page);

  const items: Item[] = [...$('library-items').querySelectorAll<HTMLLIElement>('li')].map((el) => {
    const tile = el.querySelector('a')!;
    const kinds = el.dataset.kinds!.split(' ');
    const stack = el.dataset.stack!.split('|').filter(Boolean);
    const labels = kindButtons.filter((b) => b.dataset.kind && kinds.includes(b.dataset.kind)).map((b) => b.firstChild!.textContent);
    const text = [tile.textContent, el.querySelector('[data-find]')?.textContent, el.querySelector('.addr')?.textContent, ...stack, ...labels];
    return { el, tile, detail: el.querySelector<HTMLElement>('[data-detail]'), kinds, stack, text: text.join(' ').toLowerCase() };
  });

  /* ---------- what is chosen ---------- */
  const params = new URLSearchParams(location.search);
  let kind = kindButtons.some((b) => b.dataset.kind === params.get('type')) ? params.get('type')! : '';
  let view = params.get('view') === 'list' ? 'list' : 'grid';
  // how far "show more" had got survives a reload and the back button
  let shown = Math.max(PAGE, Number(history.state?.shown) || 0);
  search.value = params.get('q') ?? '';
  tech.value = params.get('tech') ?? '';
  if (tech.selectedIndex < 0) tech.value = '';

  const address = (hash = '') => {
    const q = new URLSearchParams();
    if (kind) q.set('type', kind);
    if (tech.value) q.set('tech', tech.value);
    if (search.value.trim()) q.set('q', search.value.trim());
    if (view === 'list') q.set('view', view);
    return `${location.pathname}${q.size ? `?${q}` : ''}${hash}`;
  };
  const remember = () => history.replaceState({ shown }, '', address(location.hash));

  /* ---------- the results ---------- */
  let tiles: Item[] = [];
  const setPeek = (item?: Item) => {
    peek.replaceChildren();
    if (item) peek.append(...['[data-thumb]', 'strong', '.tags'].map((s) => item.tile.querySelector(s)!.cloneNode(true)));
  };
  function draw() {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const filtering = !!(kind || tech.value || words.length);
    const hits = items.filter((i) =>
      (!kind || i.kinds.includes(kind)) && (!tech.value || i.stack.includes(tech.value)) && words.every((w) => i.text.includes(w)));
    // the case study is pinned above the library: its card is only needed among filtered results
    tiles = filtering ? hits : hits.filter((i) => i.detail);
    const visible = new Set(tiles.slice(0, shown));
    items.forEach((i) => { i.el.hidden = !visible.has(i); });

    const left = tiles.length - visible.size;
    count.textContent = hits.length ? `Showing ${hits.length - left} of ${hits.length}` : '';
    none.hidden = hits.length > 0;
    more.hidden = left === 0;
    load.textContent = `Show ${Math.min(PAGE, left)} more`;
    more.querySelector('i')!.style.width = `${(visible.size / Math.max(tiles.length, 1)) * 100}%`;
    kindButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
    viewButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setView === view)));
    root!.dataset.view = view;
    setPeek(view === 'list' ? tiles[0] : undefined);
  }
  // New results start from their top: if the visitor is further down, bring them back to it.
  function filter() {
    shown = PAGE;
    draw();
    remember();
    if (tools.hasAttribute('data-stuck')) {
      // a hair past it, so the toolbar stays held
      const y = Math.round(top.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(tools).top)) + 2;
      const lenis = getLenis();
      if (lenis) lenis.scrollTo(y, { immediate: true, force: true }); else scrollTo(0, y);
    }
  }

  kindButtons.forEach((b) => b.addEventListener('click', () => { kind = b.dataset.kind!; filter(); }));
  viewButtons.forEach((b) => b.addEventListener('click', () => { view = b.dataset.setView!; draw(); remember(); }));
  search.addEventListener('input', filter);
  tech.addEventListener('change', filter);
  $('library-clear').addEventListener('click', () => { kind = ''; search.value = ''; tech.value = ''; filter(); search.focus(); });
  load.addEventListener('click', () => {
    const first = tiles[shown];
    shown += PAGE;
    draw();
    remember();
    first?.tile.focus({ preventScroll: true });
  });
  const hover = (e: Event) => {
    if (view !== 'list') return;
    const item = items.find((i) => i.el === (e.target as Element).closest('li'));
    if (item) setPeek(item);
  };
  $('library-items').addEventListener('pointerover', hover);
  $('library-items').addEventListener('focusin', hover);

  /* ---------- the toolbar, once it is held at the top ---------- */
  const narrow = matchMedia('(max-width: 1000px)');
  let watcher: IntersectionObserver | undefined;
  let leaver: IntersectionObserver | undefined;
  const watch = () => {
    const line = parseFloat(getComputedStyle(tools).top) || 0;
    watcher?.disconnect();
    watcher = new IntersectionObserver(([e]) => tools.toggleAttribute('data-stuck', !e.isIntersecting && e.boundingClientRect.top < line), {
      rootMargin: `${-line}px 0px 0px 0px`,
    });
    watcher.observe(top);
    // past the end of the library the toolbar is carried off the top: no longer whole below the line
    leaver?.disconnect();
    leaver = new IntersectionObserver((seen) => {
      const e = seen[seen.length - 1];
      tools.toggleAttribute('data-leaving', e.intersectionRatio < 1 && e.boundingClientRect.top < line);
    }, { rootMargin: `${-line}px 100px 100% 100px`, threshold: 1 });
    leaver.observe(tools);
  };
  narrow.addEventListener('change', watch);
  watch();

  /* ---------- the side panel ---------- */
  let current: Item | undefined;
  let stepped = false;
  let ownEntry = false; // opening the panel added a step to the history, so closing it goes back
  const idOf = (i: Item) => `#${i.el.dataset.id}`;
  const openable = () => tiles.filter((i) => i.detail);

  function show(item: Item) {
    current = item;
    const list = openable();
    const copy = item.detail!.cloneNode(true) as HTMLElement;
    copy.hidden = false;
    body.replaceChildren(copy);
    const name = item.tile.querySelector('strong')!.textContent!;
    const said = Object.assign(document.createElement('span'), { className: 'visually-hidden', textContent: `${name}, ` });
    $('panel-position').replaceChildren(said, `${list.indexOf(item) + 1} of ${list.length}`);
    panel.setAttribute('aria-label', name);
    if (!panel.open) { stepped = false; panel.showModal(); getLenis()?.stop(); }
    panel.scrollTop = 0;
  }
  function step(by: number) {
    const list = openable();
    const next = list[(list.indexOf(current!) + by + list.length) % list.length];
    show(next);
    stepped = true;
    history.replaceState(history.state, '', address(idOf(next)));
  }
  // The address decides: #project-id shows that project, anything else closes the panel.
  function sync() {
    const item = items.find((i) => i.detail && idOf(i) === location.hash);
    if (!item) { if (panel.open) panel.close(); return; }
    // a link to a project the current filters hide clears them
    if (!tiles.includes(item)) { kind = ''; search.value = ''; tech.value = ''; draw(); }
    show(item);
  }

  items.filter((i) => i.detail).forEach((i) => i.tile.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // a new tab opens the same view
    e.preventDefault();
    e.stopPropagation(); // Lenis would look for a section with this name to scroll to
    history.pushState({ shown }, '', address(idOf(i)));
    ownEntry = true;
    show(i);
  }));
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b?.dataset.step) step(Number(b.dataset.step));
    else if (b || e.target === panel) panel.close(); // the close button, or the dimmed page beside the panel
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
  });
  panel.addEventListener('close', () => {
    getLenis()?.start();
    body.replaceChildren();
    if (location.hash) { if (ownEntry) history.back(); else history.replaceState({ shown }, '', address()); }
    ownEntry = false;
    // back to the card of the project last looked at
    if (!stepped || !current) return;
    const at = tiles.indexOf(current);
    if (at >= shown) { shown = Math.ceil((at + 1) / PAGE) * PAGE; draw(); }
    current.tile.focus({ preventScroll: true });
    current.el.scrollIntoView({ block: 'nearest' });
  });
  addEventListener('popstate', sync);

  draw();
  // a type picked on another page may sit off the edge of a phone's row of types
  const on = kindButtons.find((b) => b.dataset.kind === kind)!;
  chips.scrollLeft = on.offsetLeft - chips.offsetLeft - 20;
  sync();
}
