import assert from 'node:assert/strict';
import { test } from 'node:test';
import { en } from './en.ts';
import { es } from './es.ts';
import { format, localePath } from './index.ts';

/** Lists every leaf path (e.g. "demo.errors.negative", "faq.items.3.a"). */
function leafPaths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string' || typeof value === 'number') return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leafPaths(child, prefix ? `${prefix}.${key}` : key));
}

const leaf = (dict: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], dict);

test('Spanish has exactly the same keys as English', () => {
  assert.deepEqual(leafPaths(es), leafPaths(en));
});

test('no translation is empty and placeholders match in both languages', () => {
  for (const path of leafPaths(en)) {
    const a = String(leaf(en, path));
    const b = String(leaf(es, path));
    assert.ok(a.trim().length > 0 && b.trim().length > 0, `empty value at ${path}`);
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(tokens(b), tokens(a), `placeholders differ at ${path}`);
  }
});

test('status values are language-independent identifiers', () => {
  const statuses = (d: typeof en | typeof es) => [...d.technology.pillars, ...d.technology.roadmap].map((x) => x.status);
  assert.deepEqual(statuses(es), statuses(en));
});

test('the product name is never translated', () => {
  for (const d of [en, es]) {
    assert.match(d.meta.title, /^PaperLoop: /);
  }
});

test('format and localePath', () => {
  assert.equal(format('{n} of {m} {x}', { n: 3, m: 10 }), '3 of 10 {x}');
  assert.equal(localePath('en'), '/');
  assert.equal(localePath('es'), '/es/');
});
