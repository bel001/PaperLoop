import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { contrastRatio, evaluateContrast, resolveThemeTokens } from './contrast.ts';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

test('contrast ratio matches WCAG reference values', () => {
  assert.equal(contrastRatio('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(contrastRatio('#ffffff', '#ffffff').toFixed(2), '1.00');
  // Reference: #767676 on white is the classic 4.54:1 threshold color.
  assert.equal(contrastRatio('#767676', '#ffffff').toFixed(2), '4.54');
});

test('approved Electric Ink primitives are unchanged', () => {
  const { light } = resolveThemeTokens(css);
  assert.equal(light.get('--pl-electric-blue'), '#254cff');
  assert.equal(light.get('--pl-tangerine'), '#ff6b35');
  assert.equal(light.get('--pl-sun-yellow'), '#ffd84d');
  assert.equal(light.get('--pl-deep-ink'), '#101828');
  assert.equal(light.get('--pl-cloud-white'), '#f8faff');
});

test('light-dark() tokens resolve per theme', () => {
  const tokens = resolveThemeTokens(css);
  assert.equal(tokens.light.get('--pl-color-bg'), '#f8faff');
  assert.equal(tokens.dark.get('--pl-color-bg'), '#101828');
});

test('every approved color pair meets WCAG 2.2 AA in both themes', () => {
  const failures = evaluateContrast(css).filter((result) => !result.passes);
  assert.deepEqual(
    failures.map((f) => `${f.theme}: ${f.foreground} on ${f.background} = ${f.ratio.toFixed(2)} (< ${f.minimum})`),
    [],
  );
});
