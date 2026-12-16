export const SITE = {
  name: 'Sebastian Jingoi',
  description: 'Computer science student. Projects and photography.',
  github: 'https://github.com/sjingoi',
  email: 'sebi.jingoi@gmail.com',
};

/**
 * Where photo files are served from. Paths produced by `npm run photos` (thumbs/…, large/…, full/…)
 * are resolved against this.
 *
 * - Local dev: leave unset, files are served from public/photos/ (gitignored).
 * - Production: set PUBLIC_PHOTOS_URL in the Cloudflare Pages build env to the R2 bucket's public URL,
 *   e.g. PUBLIC_PHOTOS_URL=https://photos.example.com
 */
export const PHOTOS_BASE_URL = (import.meta.env.PUBLIC_PHOTOS_URL ?? '/photos').replace(/\/$/, '');
