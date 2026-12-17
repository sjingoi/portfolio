import { getCollection } from 'astro:content';
import { PHOTOS_BASE_URL } from '../config';
import metaJson from '../content/photos.meta.json';
import { blurBackground } from './blur';

interface GeneratedMeta {
  hdr: boolean;
  /** EXIF capture time (ISO 8601), or null if the photo has none. */
  takenAt?: string | null;
  /** EXIF camera settings, or null if the photo has none. exposureTime is in seconds. */
  camera?: {
    make?: string;
    model?: string;
    lens?: string;
    focalLength?: number;
    focalLength35?: number;
    fNumber?: number;
    exposureTime?: number;
    iso?: number;
  } | null;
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

const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const roman = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

/** "SONY" + "ILCE-7M3" -> "Sony α7 III". Model names that already include the make are kept as is. */
function cameraName(make?: string, model?: string) {
  if (!model) return make && titleCase(make);
  if (/^sony$/i.test(make ?? '')) model = model.replace(/^ILCE-/, 'α').replace(/M(\d)$/, (_, n) => ` ${roman[+n]}`);
  if (!make || model.toLowerCase().startsWith(make.toLowerCase().split(' ')[0])) return model;
  return `${titleCase(make)} ${model}`;
}

/** 1/250 s for fast shutter speeds, 2.5 s for long exposures. */
function shutterSpeed(t: number) {
  return t >= 0.3 ? `${+t.toFixed(1)} s` : `1/${Math.round(1 / t)} s`;
}

/**
 * Text shown under a photo: the capture date (no time), the camera and lens, and the exposure settings.
 * Each is undefined when the photo has no such data.
 */
export function photoDetails(p: { src: string; date?: Date }) {
  const m = meta[p.src];
  // Use the date as written in EXIF (local time where the photo was taken), not converted to UTC.
  const day = m?.takenAt?.slice(0, 10) ?? p.date?.toISOString().slice(0, 10);
  const date = day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
    : undefined;

  const c = m?.camera;
  if (!c) return { date, gear: undefined, settings: undefined };
  const gear = [cameraName(c.make, c.model), c.lens].filter(Boolean).join(' · ') || undefined;
  const focal =
    c.focalLength &&
    `${+c.focalLength.toFixed(1)} mm` +
      (c.focalLength35 && Math.round(c.focalLength35) !== Math.round(c.focalLength) ? ` (${c.focalLength35} mm equiv.)` : '');
  const settings =
    [
      focal,
      c.fNumber && `ƒ/${+c.fNumber.toFixed(1)}`,
      c.exposureTime && shutterSpeed(c.exposureTime),
      c.iso && `ISO ${c.iso}`,
    ]
      .filter(Boolean)
      .join(' · ') || undefined;
  return { date, gear, settings };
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
