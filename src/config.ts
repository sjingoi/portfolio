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
 * - `astro dev`: files are served from public/photos/ (gitignored).
 * - Builds: the R2 bucket's public URL. public/photos/ is never deployed (see public/.assetsignore), so a build
 *   pointing at /photos would show 404s, and photos would stay stuck on their blurred placeholder.
 * Set PUBLIC_PHOTOS_URL to override either.
 */
export const PHOTOS_BASE_URL = (
  import.meta.env.PUBLIC_PHOTOS_URL ?? (import.meta.env.DEV ? '/photos' : 'https://photos.jingoi.com')
).replace(/\/$/, '');
