# sebsite

Personal site: projects + HDR photography. Built with [Astro](https://astro.build) as a fully static site:
every page is plain prebuilt HTML with inlined CSS, and the only JavaScript is Astro's small link-prefetch script.

```sh
npm install
npm run dev       # http://localhost:4321
npm run build     # -> dist/
npm run check     # type-check content + pages
```

## Layout

```
src/config.ts              name, links, photo base URL
src/content/projects/*.md  one file per project
src/content/photos.yaml    list of photos (order = display order)
src/layouts/Base.astro     header/nav + global styles
src/pages/                 routes: /, /projects/<id>/, /photography/, /photography/<id>/
```

## Adding a project

Create `src/content/projects/<slug>.md`:

```md
---
title: My Project
description: One line shown on the homepage.
github: https://github.com/sjingoi/my-project
url: https://my-project.example   # optional live link
year: 2026                        # optional
tags: [Rust, Networking]          # optional
order: 5                          # lower = higher on the list
draft: false                      # true hides it
---

Longer write-up in Markdown. Shown on /projects/<slug>/.
```

## Photos (HDR)

Photos are **JPEGs with an HDR gain map** (Ultra HDR / ISO 21496-1). Browsers that support it
(Chrome/Edge 116+, Safari 18+, on an HDR display) render them in HDR automatically, and every other
browser shows the normal SDR image. No JavaScript or special markup is involved.

- Lightroom: Export → File Settings: JPEG, check **HDR Output** and **Maximize Compatibility** (that's the gain map).
- Grid thumbnails are capped with CSS `dynamic-range-limit: constrained`, and the single-photo page uses `no-limit`.

### Workflow

1. Export the photo (and ideally a ~800px-wide thumbnail, also with HDR output, so the grid stays fast).
2. Upload both to the R2 bucket (below). For local testing, drop them into `public/photos/` instead
   (that folder is gitignored).
3. Add an entry to `src/content/photos.yaml`:

   ```yaml
   - id: milky-way-2025          # URL: /photography/milky-way-2025/
     src: milky-way-2025.jpg     # path in the bucket (or a full https:// URL)
     thumb: thumbs/milky-way-2025.jpg
     title: Milky Way
     location: Ontario
     date: 2025-08-14
     width: 6000                 # optional, prevents layout jump
     height: 4000
   ```

4. Commit and push. The host rebuilds the site.

> **Don't let anything recompress the images.** Re-encoding (Cloudflare Polish/Image Resizing,
> image CDNs, most editors' "save for web") usually strips the gain map and the photo becomes SDR.
> R2 serves files byte-for-byte, so it is fine.

### Cloudflare R2 setup (one-time)

1. Cloudflare dashboard → R2 → **Create bucket**, e.g. `sebsite-photos`.
2. Bucket → Settings → **Public access**: connect a custom domain (e.g. `photos.yourdomain.com`,
   recommended, cached on the CDN) or enable the `r2.dev` URL (rate-limited, fine for testing).
3. Tell the site where photos live by setting this env var on your host (and in a local `.env` if you want
   dev to use R2 too):

   ```sh
   PUBLIC_PHOTOS_URL=https://photos.yourdomain.com
   ```

   If it's unset, photos are loaded from `/photos/` (that is, `public/photos/`).

### Uploading

With [wrangler](https://developers.cloudflare.com/workers/wrangler/) (`npx wrangler login` once):

```sh
npx wrangler r2 object put sebsite-photos/milky-way-2025.jpg --remote \
  --file ~/Pictures/export/milky-way-2025.jpg \
  --content-type image/jpeg \
  --cache-control "public, max-age=31536000, immutable"
```

Or sync a whole folder with [rclone](https://developers.cloudflare.com/r2/examples/rclone/):

```sh
rclone copy ~/Pictures/site-export r2:sebsite-photos --header-upload "Cache-Control: public, max-age=31536000, immutable"
```

Because files are cached as `immutable`, upload a changed photo under a **new filename** instead of overwriting it.

## Deploying

`npm run build` outputs a static `dist/` folder that works on any static host
(Cloudflare Pages, GitHub Pages, Netlify, Vercel). Build command `npm run build`, output dir `dist`,
plus the `PUBLIC_PHOTOS_URL` env var. Set `site` in `astro.config.mjs` once you have a domain.
