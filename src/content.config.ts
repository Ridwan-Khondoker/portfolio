import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// Development work: a flagship case study, with sub-apps/integrations nested under it via `parent`.
const dev = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/dev' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    parent: z.string().optional(),
    url: z.string().url().optional(),
    place: z.string().optional(),
    role: z.string(),
    stack: z.array(z.string()),
    status: z.enum(['Live', 'In progress', 'Planned']),
    scale: z.string().optional(),
    shot: z.string().optional(),
    order: z.number().default(99),
    // true until Ridwan confirms the write-up
    draft: z.boolean().default(false),
  }),
});

// Project management / marketing clients: a light grid, not deep dives.
const clients = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/clients' }),
  schema: z.object({
    name: z.string(),
    url: z.string().url().optional(),
    scope: z.string(),
    // corner-tab label; without it the card reads Web / Social / Ads from the scope text
    tags: z.array(z.string()).optional(),
    // what the project is built with, shown under the card
    stack: z.array(z.string()).optional(),
    note: z.string().optional(),
    result: z.string().optional(),
    shot: z.string().optional(),
    shotHover: z.string().optional(),
    order: z.number().default(99),
  }),
});

// Projects still in development: preview cards under the flagship, part of the development work.
const building = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/building' }),
  schema: z.object({
    name: z.string(),
    url: z.string().url().optional(),
    scope: z.string(),
    // corner-tab label: what kind of project it is
    tags: z.array(z.string()).optional(),
    stack: z.array(z.string()).optional(),
    order: z.number().default(99),
    // scripts/capture.mjs: take the long capture with reduced motion, for a page whose scroll effects would
    // leave a seam where the stitched screens meet (it must show everything at rest under reduced motion)
    stillCapture: z.boolean().optional(),
  }),
});

export const collections = { dev, clients, building };
