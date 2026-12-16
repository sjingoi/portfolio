import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';
import { parse } from 'yaml';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    github: z.url().optional(),
    url: z.url().optional(),
    year: z.number().optional(),
    // Free-form, shown as written (e.g. "Summer 2024", "Jan–Apr 2025"). Shown instead of year when set.
    // An unquoted YAML date like 2024-05-01 is kept as "2024-05-01".
    date: z
      .preprocess((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v), z.string())
      .optional(),
    tags: z.array(z.string()).default([]),
    // Image shown next to the project on the home page: a full https:// URL, or a path under public/ like /projects/foo.png.
    thumbnail: z.string().optional(),
    // Lower numbers show first. Projects without an order go last.
    order: z.number().default(999),
    draft: z.boolean().default(false),
  }),
});

const photos = defineCollection({
  // Record each entry's position so the gallery keeps the order of the YAML file.
  loader: file('src/content/photos.yaml', {
    parser: (text) => ((parse(text) ?? []) as Record<string, unknown>[]).map((e, i) => ({ ...e, position: i })),
  }),
  schema: z.object({
    // A file name in photos/ (processed by `npm run photos`), or a full https:// URL.
    src: z.string(),
    // Only for https:// entries: optional smaller image for the grid.
    thumb: z.string().optional(),
    title: z.string().optional(),
    caption: z.string().optional(),
    alt: z.string().optional(),
    date: z.coerce.date().optional(),
    location: z.string().optional(),
    // Only for https:// entries (filled in automatically otherwise): stops layout jump while loading.
    width: z.number().optional(),
    height: z.number().optional(),
    position: z.number(),
  }),
});

export const collections = { projects, photos };
