// Proves that scripts/check-precache.mjs fails when the offline set has a
// hole, and passes on the real build. Runs after the build (see the `build`
// script). Each case copies dist/ to a scratch folder, injects one fault, and
// expects a non-zero exit and a specific message.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DIST = join(here, '..', 'dist');
const SCRATCH = join(here, '..', 'node_modules', '.cache', 'paperloop-precache-test');
const SCRIPT = join(here, 'check-precache.mjs');

let counter = 0;
function copy() {
  const dir = join(SCRATCH, `case-${++counter}`);
  mkdirSync(dir, { recursive: true });
  cpSync(DIST, dir, { recursive: true });
  return dir;
}
const check = (dir) => {
  const r = spawnSync(process.execPath, [SCRIPT, '--dist', dir], { encoding: 'utf8' });
  return { code: r.status, text: `${r.stdout}\n${r.stderr}` };
};
const asset = (dir, pattern) => readdirSync(join(dir, 'assets')).find((name) => pattern.test(name));
const edit = (file, fn) => writeFileSync(file, fn(readFileSync(file, 'utf8')));

after(() => rmSync(SCRATCH, { recursive: true, force: true }));

describe('check-precache', () => {
  it('passes on the real build', () => {
    assert.ok(existsSync(DIST), 'build first');
    const r = check(DIST);
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /check-precache OK/);
  });

  const faults = [
    ['a lazy PDF chunk is missing', (d) => rmSync(join(d, 'assets', asset(d, /^pdf-.*\.js$/))), /Precache entry has no file in dist: assets\/pdf-.*\.js/],
    ['a lazy chunk is missing from the worker list', (d) => edit(join(d, 'sw.js'), (t) => t.replace(/\{"revision":null,"url":"assets\/ScannerPage-[^"]+"\},?/, '')), /Not precached: assets\/ScannerPage-/],
    ['the image-processing chunk is missing', (d) => rmSync(join(d, 'assets', asset(d, /^src-.*\.js$/))), /Missing lazy chunk: image processing/],
    ['a font is missing', (d) => rmSync(join(d, 'assets', asset(d, /^inter-.*\.woff2$/))), /Missing font: inter/],
    ['a built file is not precached', (d) => writeFileSync(join(d, 'assets', 'extra-chunk.js'), 'export {}'), /Not precached: assets\/extra-chunk\.js/],
    ['an icon file is missing', (d) => rmSync(join(d, 'maskable-icon-512.png')), /maskable-icon-512\.png/],
    ['a manifest icon has the wrong size', (d) => edit(join(d, 'manifest.webmanifest'), (t) => t.replace('"sizes":"192x192"', '"sizes":"256x256"')), /manifest says 256x256|no 192x192/],
    ['the manifest is not linked', (d) => edit(join(d, 'index.html'), (t) => t.replace(/<link rel="manifest"[^>]*>/, '')), /does not link the manifest/],
    ['theme-color tags are missing', (d) => edit(join(d, 'index.html'), (t) => t.replace(/<meta name="theme-color"[^>]*>/g, '')), /theme-color/],
    ['an external address appears in the CSS', (d) => edit(join(d, 'assets', asset(d, /^index-.*\.css$/)), (t) => `${t}\n@import url("https://fonts.example.com/x.css");`), /Network address in assets\/index-.*\.css: https:\/\/fonts\.example\.com/],
    ['a file is over the size limit', (d) => writeFileSync(join(d, 'assets', 'huge.js'), 'x'.repeat(1024 * 1024 + 1)), /over the \d+-byte limit: assets\/huge\.js/],
    ['the worker is missing', (d) => rmSync(join(d, 'sw.js')), /sw\.js is missing/],
  ];
  for (const [name, inject, expected] of faults) {
    it(`fails when ${name}`, () => {
      const dir = copy();
      inject(dir);
      const r = check(dir);
      assert.equal(r.code, 1, r.text);
      assert.match(r.text, expected);
    });
  }
});
