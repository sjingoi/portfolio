#!/usr/bin/env node
/**
 * Process photo exports for the site.
 *
 *   npm run photos           process photos/*.jpg -> public/photos/, update metadata + photos.yaml
 *   npm run photos:upload    same, then upload new files to the R2 bucket (needs R2_BUCKET + `wrangler login`)
 *
 * For each JPEG in photos/ this writes, keeping the HDR gain map:
 *   public/photos/thumbs/<name>.<hash>.jpg   grid thumbnail, short edge 800px
 *   public/photos/large/<name>.<hash>.jpg    photo page image, long edge 2560px
 *   public/photos/full/<name>.<hash>.jpg     untouched original ("full resolution" link)
 * and records size + a tiny blurred placeholder in src/content/photos.meta.json (commit that file).
 *
 * File names contain a content hash, so files can be cached forever and re-exports just get a new name.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readdir, readFile, rm, writeFile, appendFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { parse } from 'yaml';

const ROOT = path.resolve(import.meta.dirname, '..');
const INPUT_DIR = path.join(ROOT, 'photos');
const OUT_DIR = path.join(ROOT, 'public/photos');
const META_FILE = path.join(ROOT, 'src/content/photos.meta.json');
const YAML_FILE = path.join(ROOT, 'src/content/photos.yaml');

const THUMB_SHORT_EDGE = 800;
const LARGE_LONG_EDGE = 2560;
const QUALITY = { thumb: 80, large: 88 };

const upload = process.argv.includes('--upload');
const force = process.argv.includes('--force');

const slugify = (s) =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-');

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

/**
 * Read what the site shows from a photo's EXIF block:
 *   takenAt  capture time from DateTimeOriginal (+ OffsetTimeOriginal if present), as an ISO 8601
 *            string like 2024-10-05T20:51:46-04:00
 *   camera   { make, model, lens, focalLength, focalLength35, fNumber, exposureTime, iso }, numbers as
 *            numbers (exposureTime in seconds); fields the photo doesn't have are left out
 * Both are null when the photo has no such data.
 */
function readExif(exif) {
  const none = { takenAt: null, camera: null };
  if (!exif) return none;
  // sharp gives the APP1 payload: "Exif\0\0" followed by a TIFF structure.
  const t = exif.subarray(exif.indexOf('Exif\0\0', 0, 'latin1') + 6);
  if (t.length < 8) return none;
  const le = t.toString('latin1', 0, 2) === 'II';
  const u16 = (o) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o));
  const u32 = (o) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o));
  // Bytes per value for each TIFF type: BYTE, ASCII, SHORT, LONG, RATIONAL, SBYTE, UNDEFINED, SSHORT, SLONG, SRATIONAL.
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8 };
  const tags = (ifd) => {
    const out = {};
    if (ifd + 2 > t.length) return out;
    for (let i = 0, n = u16(ifd); i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > t.length) break;
      const type = u16(e + 2);
      const count = u32(e + 4);
      const valueAt = count * (SIZE[type] ?? 1) <= 4 ? e + 8 : u32(e + 8);
      out[u16(e)] = {
        valueAt,
        ascii: () => t.toString('latin1', valueAt, valueAt + count).replace(/\0+$/, '').trim() || undefined,
        number: () => {
          if (type === 3) return u16(valueAt);
          if (type === 4) return u32(valueAt);
          if (type === 5) {
            const den = u32(valueAt + 4);
            return den ? u32(valueAt) / den : undefined;
          }
          return undefined;
        },
      };
    }
    return out;
  };
  try {
    const ifd0 = tags(u32(4));
    const sub = ifd0[0x8769] ? tags(u32(ifd0[0x8769].valueAt)) : {};

    const m = sub[0x9003]?.ascii()?.match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/);
    const offset = sub[0x9011]?.ascii()?.match(/^[+-]\d\d:\d\d$/)?.[0] ?? '';
    const takenAt = m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}${offset}` : null;

    const camera = Object.fromEntries(
      Object.entries({
        make: ifd0[0x010f]?.ascii(),
        model: ifd0[0x0110]?.ascii(),
        lens: sub[0xa434]?.ascii(),
        focalLength: sub[0x920a]?.number(),
        focalLength35: sub[0xa405]?.number() || undefined,
        fNumber: sub[0x829d]?.number(),
        exposureTime: sub[0x829a]?.number(),
        iso: sub[0x8827]?.number(),
      }).filter(([, v]) => v !== undefined && !Number.isNaN(v)),
    );
    return { takenAt, camera: Object.keys(camera).length ? camera : null };
  } catch {
    return none;
  }
}

async function processPhoto(file, hash) {
  const input = path.join(INPUT_DIR, file);
  const base = `${slugify(path.parse(file).name)}.${hash}.jpg`;
  const out = { thumb: `thumbs/${base}`, large: `large/${base}`, full: `full/${base}` };

  const meta = await sharp(input).metadata();
  const hdr = Boolean(meta.gainMap);
  const { takenAt, camera } = readExif(meta.exif);
  // EXIF orientation 5-8 means the image is stored rotated 90°.
  const rotated = (meta.orientation ?? 1) >= 5;
  const width = rotated ? meta.height : meta.width;
  const height = rotated ? meta.width : meta.height;

  // keepGainMap(): resize the SDR base image and its gain map together, so the result is still HDR.
  const pipeline = () => (hdr ? sharp(input).keepGainMap() : sharp(input)).rotate();

  await pipeline()
    .resize({ width: THUMB_SHORT_EDGE, height: THUMB_SHORT_EDGE, fit: 'outside', withoutEnlargement: true })
    .jpeg({ quality: QUALITY.thumb, mozjpeg: !hdr })
    .toFile(path.join(OUT_DIR, out.thumb));

  const large = await pipeline()
    .resize({ width: LARGE_LONG_EDGE, height: LARGE_LONG_EDGE, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: QUALITY.large, mozjpeg: !hdr })
    .toFile(path.join(OUT_DIR, out.large));

  await copyFile(input, path.join(OUT_DIR, out.full));

  // ~20px wide WebP shown blurred while the real image loads.
  const tiny = await sharp(input).rotate().resize({ width: 20, height: 20, fit: 'inside' }).webp({ quality: 40 }).toBuffer();
  const placeholder = `data:image/webp;base64,${tiny.toString('base64')}`;

  return { hash, hdr, takenAt, camera, width, height, largeWidth: large.width, largeHeight: large.height, ...out, placeholder };
}

function r2Put(bucket, key, file) {
  execFileSync(
    'npx',
    [
      'wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--remote',
      '--file', file,
      '--content-type', 'image/jpeg',
      '--cache-control', 'public, max-age=31536000, immutable',
    ],
    { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } },
  );
}

async function main() {
  if (!existsSync(INPUT_DIR)) {
    await mkdir(INPUT_DIR);
    console.log('Created photos/. Put your gain-map JPEG exports there and run this again.');
    return;
  }
  for (const d of ['thumbs', 'large', 'full']) await mkdir(path.join(OUT_DIR, d), { recursive: true });

  const allFiles = (await readdir(INPUT_DIR)).filter((f) => !f.startsWith('.'));
  const files = allFiles.filter((f) => /\.jpe?g$/i.test(f)).sort();
  for (const f of allFiles.filter((f) => !files.includes(f))) {
    console.warn(`skipping ${f}: only JPEGs with a gain map are supported (re-export it as JPEG with HDR output)`);
  }
  const oldMeta = await readJson(META_FILE, {});
  const meta = {};

  for (const file of files) {
    const buf = await readFile(path.join(INPUT_DIR, file));
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 8);
    const prev = oldMeta[file];
    const outputsExist = prev && ['thumb', 'large', 'full'].every((k) => existsSync(path.join(OUT_DIR, prev[k])));
    if (!force && prev?.hash === hash && outputsExist) {
      // Entries from before EXIF data was recorded: fill it in without reprocessing.
      meta[file] = 'camera' in prev ? prev : { ...prev, ...readExif((await sharp(buf).metadata()).exif) };
      continue;
    }
    const t0 = Date.now();
    meta[file] = { ...(await processPhoto(file, hash)), uploaded: false };
    const m = meta[file];
    console.log(`processed ${file} (${m.width}x${m.height}${m.hdr ? ', HDR' : ', no gain map: SDR only'}) in ${Date.now() - t0}ms`);
  }

  // Remove generated files that no longer belong to any photo.
  const keep = new Set(Object.values(meta).flatMap((m) => [m.thumb, m.large, m.full]));
  for (const d of ['thumbs', 'large', 'full']) {
    for (const f of await readdir(path.join(OUT_DIR, d))) {
      if (!keep.has(`${d}/${f}`)) await rm(path.join(OUT_DIR, d, f));
    }
  }

  // Add new photos to photos.yaml so they show up; titles etc. are filled in by hand.
  const yamlText = existsSync(YAML_FILE) ? await readFile(YAML_FILE, 'utf8') : '';
  const entries = parse(yamlText) ?? [];
  const listed = new Set(entries.map((e) => e.src));
  const ids = new Set(entries.map((e) => e.id));
  const added = [];
  for (const file of files) {
    if (listed.has(file)) continue;
    let id = slugify(path.parse(file).name);
    while (ids.has(id)) id += '-2';
    ids.add(id);
    added.push(`\n- id: ${id}\n  src: ${file}\n  title: ''\n`);
  }
  if (added.length) {
    await appendFile(YAML_FILE, added.join(''));
    console.log(`added ${added.length} new photo(s) to src/content/photos.yaml (fill in titles there)`);
  }
  for (const e of entries) {
    if (!/^https?:\/\//.test(e.src) && !meta[e.src]) console.warn(`warning: photos.yaml entry "${e.id}" points at ${e.src}, which isn't in photos/`);
  }

  // Save before uploading so processing isn't lost if the upload fails.
  await writeFile(META_FILE, JSON.stringify(meta, null, 2) + '\n');

  if (upload) {
    let who = '';
    try {
      who = execFileSync('npx', ['wrangler', 'whoami'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
      });
    } catch (e) {
      who = `${e.stdout ?? ''}${e.stderr ?? ''}`;
    }
    if (/not authenticated/i.test(who) || !/logged in/i.test(who)) {
      throw new Error('Not logged in to Cloudflare. Run `npx wrangler login` once, then run this again.');
    }
    const bucket = process.env.R2_BUCKET;
    if (!bucket) throw new Error('Set R2_BUCKET (e.g. in .env) to upload.');
    for (const [file, m] of Object.entries(meta)) {
      if (m.uploaded && !force) continue;
      console.log(`uploading ${file} -> ${bucket}`);
      for (const k of ['thumb', 'large', 'full']) r2Put(bucket, m[k], path.join(OUT_DIR, m[k]));
      m.uploaded = true;
      await writeFile(META_FILE, JSON.stringify(meta, null, 2) + '\n'); // save progress as we go
    }
  }

  await writeFile(META_FILE, JSON.stringify(meta, null, 2) + '\n');
  const pending = Object.values(meta).filter((m) => !m.uploaded).length;
  console.log(`${files.length} photo(s) ready.${pending ? ` ${pending} not uploaded yet: run npm run photos:upload` : ''}`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
