export type SearchParams = Record<string, string | string[] | undefined>;

/** First value of a query-string parameter. */
export function sp(params: SearchParams, key: string): string | undefined {
  const v = params[key];
  return Array.isArray(v) ? v[0] : v;
}
