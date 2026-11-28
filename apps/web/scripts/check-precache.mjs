// Build check for offline use. It runs after `vite build` (see the `build`
// script), so `validate` fails when the production build could not run
// offline. Deterministic: it reads only dist/.
//
//   node scripts/check-precache.mjs [--dist <folder>]
//
// What it proves, in order:
//   1. Every file the build emitted is in the service worker's precache
//      (the only exception is sw.js itself, which the browser installs).
//   2. Every precache entry exists in dist.
//   3. The pieces the offline flow needs are present and precached: index.html,
//      the manifest and its icons (with the declared sizes), the three
//      fonts, and the lazy chunks for the PDF engine, image processing, and
//      the scanner page (found by content, not by file name).
//   4. Everything index.html and the CSS point to exists and is precached.
//   5. No HTML, CSS, manifest, or worker mentions a network address, except
//      the listed strings that are never requested.
//   6. Sizes stay inside their budgets.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const distArg = args.indexOf('--dist') >= 0 ? args[args.indexOf('--dist') + 1] : undefined;
const DIST = distArg ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const MAX_FILE_BYTES = 1024 * 1024; // matches maximumFileSizeToCacheInBytes in vite.config.ts
const MAX_TOTAL_BYTES = 2.5 * 1024 * 1024;

/** Files that are in dist but deliberately not precached, each with its reason. */
const EXCLUDED = {
  'sw.js': 'the service worker itself: the browser installs and updates it, it never caches itself',
  '_headers': 'Pages host instructions; not a served browser resource',
  '_redirects': 'Pages host instructions; not a served browser resource',
  'release-manifest.json': 'release verification metadata; not required by the offline app',
};

/** Strings that look like addresses but are never requested. */
const NOT_REQUESTED = [
  { url: 'https://bit.ly/wb-precache', in: ['sw.js'], why: 'text of a Workbox console warning' },
  { url: 'http://www.w3.org/2000/svg', in: ['.css', '.html'], why: 'SVG XML namespace inside a data URI, not a request' },
];

const failures = [];
const fail = (message) => failures.push(message);

if (!existsSync(DIST)) {
  console.error(`check-precache: ${DIST} does not exist. Run the build first.`);
  process.exit(1);
}

const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else files.push({ path: relative(DIST, full).split(sep).join('/'), bytes: statSync(full).size });
  }
})(DIST);
const byPath = new Map(files.map((f) => [f.path, f]));
const read = (path) => readFileSync(join(DIST, path), 'utf8');

// ---- 1. The precache list, read from the built worker ----
if (!byPath.has('sw.js')) fail('sw.js is missing: the service worker was not built.');
const worker = byPath.has('sw.js') ? read('sw.js') : '';
const listed = [...worker.matchAll(/\{"revision":(null|"[^"]*"),"url":"([^"]+)"\}/g)].map((m) => ({ url: m[2].replace(/^\//, ''), revision: m[1] }));
if (listed.length === 0) fail('No precache entries found in sw.js (the manifest was not injected).');
// The plugin lists the manifest file twice (glob plus its own entry). Workbox accepts the
// same URL with the same revision; the same URL with two revisions would throw at install.
const revisions = new Map();
for (const { url, revision } of listed) revisions.set(url, new Set([...(revisions.get(url) ?? []), revision]));
for (const [url, set] of revisions) if (set.size > 1) fail(`Precache lists ${url} with different revisions.`);
const entries = [...revisions.keys()];
const precached = new Set(entries);
const repeated = listed.length - precached.size;

for (const file of files) {
  if (precached.has(file.path)) continue;
  if (file.path in EXCLUDED) continue;
  fail(`Not precached: ${file.path} (${file.bytes} bytes). A file the build emits is missing from the offline set.`);
}
for (const url of precached) if (!byPath.has(url)) fail(`Precache entry has no file in dist: ${url}`);

// ---- 2. Essential pieces, by role ----
const need = (path) => {
  if (!byPath.has(path)) fail(`Missing essential file: ${path}`);
  else if (!precached.has(path)) fail(`Essential file is not precached: ${path}`);
};
need('index.html');
need('manifest.webmanifest');

for (const family of ['space-grotesk', 'inter', 'jetbrains-mono']) {
  const found = files.filter((f) => f.path.startsWith('assets/') && f.path.includes(family) && f.path.endsWith('.woff2'));
  if (found.length === 0) fail(`Missing font: ${family} (.woff2)`);
  for (const f of found) need(f.path);
}

const jsFiles = files.filter((f) => f.path.endsWith('.js') && f.path !== 'sw.js');
const chunkWith = (label, markers) => {
  const hit = jsFiles.find((f) => markers.every((m) => read(f.path).includes(m)));
  if (!hit) fail(`Missing lazy chunk: ${label} (no JavaScript file contains ${markers.map((m) => JSON.stringify(m)).join(' and ')}).`);
  else need(hit.path);
  return hit?.path;
};
const chunks = {
  'PDF engine': chunkWith('PDF engine', ['%PDF-', 'PDFDocument']),
  'image processing': chunkWith('image processing', ['jsQR']),
  'scanner page': jsFiles.find((f) => /(^|\/)ScannerPage-[^/]+\.js$/.test(f.path))?.path,
};
if (!chunks['scanner page']) fail('Missing lazy chunk: scanner page (no assets/ScannerPage-*.js).');
else need(chunks['scanner page']);

// ---- 3. Manifest ----
let manifest = null;
if (byPath.has('manifest.webmanifest')) {
  try {
    manifest = JSON.parse(read('manifest.webmanifest'));
  } catch {
    fail('manifest.webmanifest is not valid JSON.');
  }
}
if (manifest) {
  for (const key of ['name', 'short_name', 'start_url', 'scope', 'id', 'display', 'theme_color', 'background_color', 'lang']) {
    if (typeof manifest[key] !== 'string' || manifest[key] === '') fail(`Manifest field is missing or empty: ${key}`);
  }
  if (manifest.name !== 'PaperLoop') fail('Manifest name must be "PaperLoop".');
  if (manifest.display !== 'standalone') fail('Manifest display must be "standalone".');
  const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
  if (!icons.some((i) => i.sizes === '192x192' && !i.purpose)) fail('Manifest has no 192x192 icon.');
  if (!icons.some((i) => i.sizes === '512x512' && !i.purpose)) fail('Manifest has no 512x512 icon.');
  if (!icons.some((i) => i.purpose === 'maskable')) fail('Manifest has no maskable icon.');
  for (const icon of icons) {
    const path = String(icon.src ?? '').replace(/^\//, '');
    need(path);
    if (byPath.has(path) && path.endsWith('.png')) {
      const png = readFileSync(join(DIST, path));
      const size = `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
      if (size !== icon.sizes) fail(`Icon ${path} is ${size} but the manifest says ${icon.sizes}.`);
    }
  }
}

// ---- 4. What index.html and the CSS point to ----
const localRef = (ref, from) => {
  if (!ref || /^(data:|#|mailto:)/.test(ref)) return null;
  const clean = ref.split(/[?#]/)[0];
  return clean.startsWith('/') ? clean.slice(1) : posix.normalize(posix.join(posix.dirname(from), clean));
};
if (byPath.has('index.html')) {
  const html = read('index.html');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const path = localRef(ref, 'index.html');
    if (path) need(path);
  }
  if (!/rel="manifest"/.test(html)) fail('index.html does not link the manifest.');
  if (!/name="theme-color"[^>]*prefers-color-scheme: light/.test(html) || !/name="theme-color"[^>]*prefers-color-scheme: dark/.test(html)) {
    fail('index.html needs theme-color meta tags for the light and dark schemes.');
  }
}
for (const css of files.filter((f) => f.path.endsWith('.css'))) {
  for (const [, ref] of read(css.path).matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
    const path = localRef(ref, css.path);
    if (path) need(path);
  }
}

// ---- 5. No network addresses ----
const scanned = files.filter((f) => /\.(html|css|webmanifest)$/.test(f.path) || f.path === 'sw.js');
const allowedSeen = [];
for (const file of scanned) {
  for (const [url] of read(file.path).matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) {
    const allowed = NOT_REQUESTED.find((a) => a.url === url && a.in.some((k) => file.path === k || file.path.endsWith(k)));
    if (allowed) allowedSeen.push(`${file.path}: ${url} (${allowed.why})`);
    else fail(`Network address in ${file.path}: ${url}`);
  }
}

// ---- 6. Budgets ----
const total = entries.reduce((sum, url) => sum + (byPath.get(url)?.bytes ?? 0), 0);
for (const file of files) if (file.bytes > MAX_FILE_BYTES) fail(`File over the ${MAX_FILE_BYTES}-byte limit: ${file.path} (${file.bytes})`);
if (total > MAX_TOTAL_BYTES) fail(`Precache over budget: ${total} bytes (limit ${MAX_TOTAL_BYTES}).`);

// ---- Report ----
const kib = (n) => (n / 1024).toFixed(1).padStart(8);
console.log(`\ncheck-precache: ${DIST}`);
for (const url of [...precached].sort()) console.log(`  ${kib(byPath.get(url)?.bytes ?? 0)} KiB  ${url}`);
console.log(`  ${'-'.repeat(32)}`);
if (repeated > 0) console.log(`  note: ${repeated} identical repeated entr${repeated === 1 ? 'y' : 'ies'} (same URL and revision), accepted by Workbox`);
console.log(`  ${kib(total)} KiB  precache total (${precached.size} entries; budget ${(MAX_TOTAL_BYTES / 1024).toFixed(0)} KiB, per file ${(MAX_FILE_BYTES / 1024).toFixed(0)} KiB)`);
console.log(`  ${kib(byPath.get('sw.js')?.bytes ?? 0)} KiB  sw.js (not precached: ${EXCLUDED['sw.js']})`);
for (const [role, path] of Object.entries(chunks)) console.log(`  lazy chunk, ${role}: ${path ?? 'MISSING'}`);
for (const line of allowedSeen) console.log(`  allowed address: ${line}`);

if (failures.length > 0) {
  console.error(`\ncheck-precache FAILED (${failures.length}):`);
  for (const message of failures) console.error(`  - ${message}`);
  process.exit(1);
}
console.log('\ncheck-precache OK');
