import type { CollectionEntry } from 'astro:content';

/** Corner-tab label for a client: the entry's own tags, or short service tags read from its
 *  scope text (nothing invented). */
export function clientTags(client: CollectionEntry<'clients'>): string[] {
  if (client.data.tags) return client.data.tags;
  const s = client.data.scope.toLowerCase();
  return [
    /website|site\b/.test(s) && 'Web',
    /social/.test(s) && 'Social',
    /\bads?\b|campaign/.test(s) && 'Ads',
    /community|membership/.test(s) && 'Community',
  ].filter((t): t is string => !!t).slice(0, 3);
}
