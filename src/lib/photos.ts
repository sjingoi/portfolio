import { getCollection } from 'astro:content';
import { PHOTOS_BASE_URL } from '../config';
import metaJson from '../content/photos.meta.json';

interface GeneratedMeta {
  hdr: boolean;
  /** EXIF capture time (ISO 8601), or null if the photo has none. */
  takenAt?: string | null;
  width: number;
  height: number;
  largeWidth: number;
  largeHeight: number;
  thumb: string;
  large: string;
  full: string;
  placeholder: string;
}
const meta = metaJson as Record<string, GeneratedMeta>;

const url = (p: string) => (/^https?:\/\//.test(p) ? p : `${PHOTOS_BASE_URL}/${p.replace(/^\//, '')}`);

/** Blurred, scaled-up version of the tiny placeholder, usable as a CSS background. */
function blurBackground(dataUri: string, w: number, h: number) {
  const vh = Math.round((100 * h) / w);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 ${vh}' preserveAspectRatio='none'>` +
    `<filter id='b' color-interpolation-filters='sRGB'><feGaussianBlur stdDeviation='3'/>` +
    `<feComponentTransfer><feFuncA type='discrete' tableValues='1 1'/></feComponentTransfer></filter>` +
    `<image width='100' height='${vh}' preserveAspectRatio='none' filter='url(#b)' href='${dataUri}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export interface PhotoEntry {
  src: string;
  thumb?: string;
  width?: number;
  height?: number;
}

/** Resolve a photos.yaml entry to concrete URLs, using output from `npm run photos` when available. */
export function resolvePhoto(p: PhotoEntry) {
  const m = meta[p.src];
  if (!m) {
    // Not processed by the script (e.g. a full https:// URL): use what the entry says.
    return {
      thumb: url(p.thumb ?? p.src),
      large: url(p.src),
      full: url(p.src),
      width: p.width,
      height: p.height,
      background: undefined,
      hdr: undefined,
    };
  }
  return {
    thumb: url(m.thumb),
    large: url(m.large),
    full: url(m.full),
    width: m.largeWidth,
    height: m.largeHeight,
    fullWidth: m.width,
    fullHeight: m.height,
    background: blurBackground(m.placeholder, m.width, m.height),
    hdr: m.hdr,
  };
}

/** When a photo was taken: EXIF capture time, else the yaml `date`. */
function takenTime(p: { src: string; date?: Date }) {
  const exif = meta[p.src]?.takenAt;
  const t = exif ? Date.parse(exif) : p.date?.getTime();
  return t === undefined || Number.isNaN(t) ? undefined : t;
}

/** All photos, newest first by capture date. Photos without a date go last, in photos.yaml order. */
export async function getPhotos() {
  return (await getCollection('photos')).sort((a, b) => {
    const ta = takenTime(a.data);
    const tb = takenTime(b.data);
    if (ta !== tb) return tb === undefined ? -1 : ta === undefined ? 1 : tb - ta;
    return a.data.position - b.data.position;
  });
}
