// Run from any directory: node apps/web/acceptance/check-browser-bundle.mjs
// Rebuilds with source maps in an ignored temporary directory, then checks the
// sources of every emitted browser chunk AND the service worker. No maps or
// instrumented output are deployed. This verifies bundle membership, not the
// absence of vulnerabilities in the full dependency tree.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const web = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scratch = join(web, '../../.tmp/phase06');
mkdirSync(scratch, { recursive: true });
const outDir = mkdtempSync(join(scratch, 'bundle-audit-'));
await build({ root: web, configFile: join(web, 'vite.config.ts'), build: { outDir, sourcemap: true } });

const maps = [];
function walk(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith('.js.map')) maps.push(path);
  }
}
walk(outDir);
assert(maps.some((path) => path.endsWith('sw.js.map')), 'service worker source map missing');
assert(maps.some((path) => !path.endsWith('sw.js.map')), 'application source maps missing');
const sources = maps.flatMap((path) => JSON.parse(readFileSync(path, 'utf8')).sources).map((source) => source.replaceAll('\\', '/'));
for (const name of ['workbox-window', 'workbox-precaching']) {
  assert(sources.some((source) => source.includes(`/node_modules/${name}/`)), `positive control missing: ${name}`);
}
for (const name of ['glob', 'minimatch', 'workbox-build', 'wrangler', 'miniflare', 'workerd', '@playwright/test', '@axe-core/playwright', 'axe-core']) {
  assert(!sources.some((source) => source.includes(`/node_modules/${name}/`)), `build-time package shipped: ${name}`);
}
console.log(`Browser bundle audit OK: ${maps.length} source maps; glob, minimatch and workbox-build absent; Workbox runtime positive controls present.`);
