// @ts-check
import { defineConfig } from 'astro/config';

// Fully static output: every page is prebuilt HTML, so it can be hosted anywhere.
export default defineConfig({
  site: 'https://jingoi.com',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  build: { inlineStylesheets: 'always' },
});
