import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { clientTags } from './clients';
import type { Kind } from '../data/kinds';

// Screenshots written by scripts/capture.mjs: <slug>-desktop.webp / <slug>-mobile.webp, and the
// long page captures (<slug>-desktop-long.webp / <slug>-mobile-long.webp) whose top the previews show
const shots = import.meta.glob<{ default: ImageMetadata }>('/src/assets/shots/*.webp', { eager: true });
export type ShotView = 'desktop' | 'mobile' | 'desktop-long' | 'mobile-long';
export const shot = (slug: string | undefined, view: ShotView = 'desktop') =>
  slug ? shots[`/src/assets/shots/${slug}-${view}.webp`]?.default : undefined;

/** What a preview shows: the top of the long page capture when there is one, else the single-screen shot. */
export const pageShot = (slug: string) => shot(slug, 'desktop-long') ?? shot(slug, 'desktop');
export const phoneShot = (slug: string) => shot(slug, 'mobile-long') ?? shot(slug, 'mobile');

export type DevProject = CollectionEntry<'dev'> & { children: CollectionEntry<'dev'>[] };

export async function getDevProjects(): Promise<DevProject[]> {
  const all = (await getCollection('dev')).sort((a, b) => a.data.order - b.data.order);
  return all
    .filter((e) => !e.data.parent)
    .map((p) => ({ ...p, children: all.filter((c) => c.data.parent === p.id) }));
}

/** One entry of the project library, whichever collection it comes from. */
export interface LibraryProject {
  id: string;
  name: string;
  url?: string;
  scope: string;
  /** short label: what kind of project it is */
  tags: string[];
  stack: string[];
  kinds: Kind[];
  result?: string;
  /** screenshot slug */
  shot: string;
  /** place among the best projects on the home page */
  featured?: number;
  /** address of its case study, for a flagship */
  caseStudy?: string;
}

/** Everything in the library: the case studies, then every client and project. The best ones come
 *  first, then those with a screenshot, each group in its own `order`. */
export async function getLibrary(): Promise<LibraryProject[]> {
  const studies = (await getDevProjects()).map(({ id, data: d }) => ({
    id, name: d.title, url: d.url, scope: d.summary, tags: ['Case study'], stack: d.stack, kinds: d.kinds ?? [],
    shot: d.shot ?? id, caseStudy: `/work/${id}`,
  }));
  const clients = (await getCollection('clients')).map((c) => ({ ...c.data, id: c.id, tags: clientTags(c) }));
  const building = (await getCollection('building')).map((p) => ({ ...p.data, id: p.id, tags: p.data.tags ?? [] }));
  const rest = [...clients, ...building]
    .map(({ stack = [], ...p }) => ({ ...p, stack, shot: p.id }))
    .sort((a, b) =>
      (a.featured ?? 999) - (b.featured ?? 999) ||
      Number(!pageShot(a.shot)) - Number(!pageShot(b.shot)) ||
      a.order - b.order ||
      a.name.localeCompare(b.name));
  return [...studies, ...rest];
}

export const host = (url?: string) => (url ? new URL(url).hostname.replace(/^www\./, '') : undefined);

/** Everything in the log: dev projects, their sub-apps, projects in development and every client. */
export async function projectCount() {
  return (await getCollection('dev')).length + (await getCollection('building')).length + (await getCollection('clients')).length;
}
