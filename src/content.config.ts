import { defineCollection } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    github: z.string().url().optional(),
    url: z.string().url().optional(),
    year: z.number().optional(),
    tags: z.array(z.string()).default([]),
    // Lower numbers show first. Projects without an order go last.
    order: z.number().default(999),
    draft: z.boolean().default(false),
  }),
});

const photos = defineCollection({
  loader: file('src/content/photos.yaml'),
  schema: z.object({
    // Filename relative to PHOTOS_BASE_URL, or a full https:// URL.
    src: z.string(),
    // Optional smaller image for the grid. Falls back to `src`.
    thumb: z.string().optional(),
    title: z.string().optional(),
    caption: z.string().optional(),
    alt: z.string().optional(),
    date: z.coerce.date().optional(),
    location: z.string().optional(),
    // Pixel dimensions: optional, but they stop the page jumping while the image loads.
    width: z.number().optional(),
    height: z.number().optional(),
  }),
});

export const collections = { projects, photos };
