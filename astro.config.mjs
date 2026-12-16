// @ts-check
import { defineConfig } from 'astro/config';

// Fully static output: every page is prebuilt HTML, so it can be hosted anywhere.
export default defineConfig({
  // Set this to your real domain once you have one (used for canonical URLs).
  // site: 'https://example.com',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  build: { inlineStylesheets: 'always' },
});
