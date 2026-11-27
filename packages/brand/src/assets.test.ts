// Verifies the committed production assets: presence, dimensions, ICO
// structure, and that every SVG is self-contained (no external references).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const dir = (path: string) => new URL(`../${path}/`, import.meta.url);
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));

/** Reads width and height from a PNG IHDR chunk. */
const pngSize = (buffer: Buffer) => {
  assert.equal(buffer.subarray(1, 4).toString('ascii'), 'PNG');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
};

const EXPECTED_PNGS: Record<string, [number, number]> = {
  'icons/favicon-16x16.png': [16, 16],
  'icons/favicon-32x32.png': [32, 32],
  'icons/apple-touch-icon.png': [180, 180],
  'icons/icon-192.png': [192, 192],
  'icons/icon-512.png': [512, 512],
  'icons/maskable-icon-512.png': [512, 512],
  'social/og-en-1200x630.png': [1200, 630],
  'social/og-es-1200x630.png': [1200, 630],
  'social/github-social-preview-1280x640.png': [1280, 640],
};

test('raster icons and social images have the required dimensions', () => {
  for (const [file, [width, height]] of Object.entries(EXPECTED_PNGS)) {
    assert.deepEqual(pngSize(read(file)), { width, height }, file);
  }
});

test('favicon.ico contains 16, 32, and 48 px PNG entries', () => {
  const ico = read('icons/favicon.ico');
  assert.equal(ico.readUInt16LE(2), 1, 'type is icon');
  const count = ico.readUInt16LE(4);
  const sizes = Array.from({ length: count }, (_, i) => ico.readUInt8(6 + i * 16));
  assert.deepEqual(sizes, [16, 32, 48]);
  for (let i = 0; i < count; i++) {
    const offset = ico.readUInt32LE(6 + i * 16 + 12);
    assert.equal(ico.subarray(offset + 1, offset + 4).toString('ascii'), 'PNG');
  }
});

test('logo family is complete', () => {
  const files = readdirSync(dir('logo')).filter((f) => f.endsWith('.svg'));
  for (const name of [
    'paperloop-logo.svg',
    'paperloop-horizontal-dark.svg',
    'paperloop-horizontal-black.svg',
    'paperloop-horizontal-white.svg',
    'paperloop-vertical-light.svg',
    'paperloop-vertical-dark.svg',
    'paperloop-vertical-black.svg',
    'paperloop-vertical-white.svg',
    'paperloop-symbol.svg',
    'paperloop-symbol-black.svg',
    'paperloop-symbol-white.svg',
    'paperloop-symbol-small.svg',
    'paperloop-symbol-small-black.svg',
    'paperloop-symbol-small-white.svg',
    'paperloop-wordmark.svg',
    'paperloop-wordmark-white.svg',
    'paperloop-print.svg',
  ]) {
    assert.ok(files.includes(name), `missing ${name}`);
  }
});

test('production SVGs are self-contained, outlined, and valid', () => {
  const svgs = [
    ...readdirSync(dir('logo')).filter((f) => f.endsWith('.svg')).map((f) => `logo/${f}`),
    'icons/favicon.svg',
  ];
  for (const file of svgs) {
    const svg = read(file).toString('utf8');
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="[\d. -]+"/, file);
    assert.doesNotMatch(svg, /<text|<image|href="http|url\(http|@import|NaN|var\(/, file);
    assert.match(svg, /<title>[^<]+<\/title>/, `${file} has an accessible title`);
  }
});
