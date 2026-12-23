// The project library's type filters, in the order they show. A project lists one or more of these ids as `kinds`.
export const kinds = [
  { id: 'websites', label: 'Websites' },
  { id: 'stores', label: 'Online stores' },
  { id: 'apps', label: 'Dashboards & apps' },
  { id: 'social', label: 'Social & ads' },
] as const;

export type Kind = (typeof kinds)[number]['id'];
export const kindIds = kinds.map((k) => k.id) as [Kind, ...Kind[]];
export const kindLabel = (id: Kind) => kinds.find((k) => k.id === id)!.label;
