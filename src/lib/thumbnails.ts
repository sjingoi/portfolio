import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { blurBackground } from './blur';

export interface Thumbnail {
  src: string;
  width?: number;
  height?: number;
  /** Blurred placeholder as a CSS background, if the image could be read at build time. */
  background?: string;
}

const cache = new Map<string, Promise<Thumbnail>>();

async function load(src: string): Promise<Buffer> {
  if (/^https?:\/\//.test(src)) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }
  return readFile(join(process.cwd(), 'public', src));
}

async function build(src: string): Promise<Thumbnail> {
  try {
    const input = await load(src);
    const { width, height } = await sharp(input).metadata();
    // ~20px wide WebP shown blurred while the real image loads (the original is still what's served).
    const tiny = await sharp(input).resize(20).webp({ quality: 50 }).toBuffer();
    const placeholder = `data:image/webp;base64,${tiny.toString('base64')}`;
    return { src, width, height, background: width && height ? blurBackground(placeholder, width, height) : undefined };
  } catch (e) {
    console.warn(`[thumbnails] no placeholder for ${src}: ${(e as Error).message}`);
    return { src };
  }
}

/** Size and blurred placeholder for a project thumbnail. Fetched once per build; never throws. */
export function resolveThumbnail(src: string) {
  let t = cache.get(src);
  if (!t) cache.set(src, (t = build(src)));
  return t;
}
