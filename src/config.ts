export const SITE = {
  name: 'Sebastian Jingoi',
  description: 'Computer science student. Projects and photography.',
  github: 'https://github.com/sjingoi',
  email: 'sebi.jingoi@gmail.com',
};

/**
 * Where photo files are served from. Entries in src/content/photos.yaml with a
 * relative `src` (e.g. "milky-way.jpg") are resolved against this.
 *
 * - Local dev: leave unset, files are read from public/photos/.
 * - R2: set PUBLIC_PHOTOS_URL in .env (or your host's build env), e.g.
 *   PUBLIC_PHOTOS_URL=https://photos.example.com
 */
export const PHOTOS_BASE_URL = (import.meta.env.PUBLIC_PHOTOS_URL ?? '/photos').replace(/\/$/, '');

export function photoUrl(src: string): string {
  return /^https?:\/\//.test(src) ? src : `${PHOTOS_BASE_URL}/${src.replace(/^\//, '')}`;
}
