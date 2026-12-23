import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';

// Screenshots written by scripts/capture.mjs: <slug>-desktop.webp / <slug>-mobile.webp, and the
// long page captures (<slug>-desktop-long.webp / <slug>-mobile-long.webp) whose top the roster cards show
const shots = import.meta.glob<{ default: ImageMetadata }>('/src/assets/shots/*.webp', { eager: true });
export type ShotView = 'desktop' | 'mobile' | 'desktop-long' | 'mobile-long';
export const shot = (slug: string | undefined, view: ShotView = 'desktop') =>
  slug ? shots[`/src/assets/shots/${slug}-${view}.webp`]?.default : undefined;

export type DevProject = CollectionEntry<'dev'> & { children: CollectionEntry<'dev'>[] };

export async function getDevProjects(): Promise<DevProject[]> {
  const all = (await getCollection('dev')).sort((a, b) => a.data.order - b.data.order);
  return all
    .filter((e) => !e.data.parent)
    .map((p) => ({ ...p, children: all.filter((c) => c.data.parent === p.id) }));
}

export async function getClients() {
  return (await getCollection('clients')).sort((a, b) => a.data.order - b.data.order);
}

export async function getBuilding() {
  return (await getCollection('building')).sort((a, b) => a.data.order - b.data.order);
}

export const host = (url?: string) => (url ? new URL(url).hostname.replace(/^www\./, '') : undefined);

/** Everything in the log: dev projects, their sub-apps, projects in development and every client. */
export async function projectCount() {
  return (await getCollection('dev')).length + (await getCollection('building')).length + (await getCollection('clients')).length;
}
