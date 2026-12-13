import type { APIRoute } from 'astro';
import { getDevProjects } from '../lib/data';

// Every page search engines should know about: the fixed pages plus one per case study.
export const GET: APIRoute = async ({ site }) => {
  const paths = ['/', '/work', '/technologies', '/about', '/contact', ...(await getDevProjects()).map((p) => `/work/${p.id}`)];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site)}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
