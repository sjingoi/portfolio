## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)

## This project

- Static output only (no adapter). Keep pages JS-free apart from Astro's prefetch.
- Projects: `src/content/projects/*.md`. Photos: `src/content/photos.yaml`, files served from `PUBLIC_PHOTOS_URL` (R2) or `public/photos/` locally (gitignored).
- Photos are gain-map (Ultra HDR) JPEGs: never re-encode them or route them through image optimization (`astro:assets`), which strips the gain map.
- Run `npm run check` and `npm run build` before committing.
