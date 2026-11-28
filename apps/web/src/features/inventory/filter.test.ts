import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Item, ItemId } from '@paperloop/core';
import { slugify, parseImportText } from '../workspaces/transfer.ts';
import { DEFAULT_FILTER, filterFromParams, filterItems, filterToParams } from './filter.ts';

const item = (id: string, name: string, extra: Partial<Item> = {}): Item => ({
  id: `itm_${id}-000001` as ItemId,
  name,
  sku: '',
  unit: 'box',
  quantity: 5,
  minimum: 0,
  archived: false,
  ...extra,
});

const items = [
  item('a', 'Café en grano', { sku: 'CF-01', unit: 'kg', quantity: 2, minimum: 3 }),
  item('b', 'Supply boxes', { sku: 'BOX-001' }),
  item('c', 'Old labels', { archived: true, unit: 'pack' }),
  item('d', 'Water', { unit: 'bottle', quantity: 0, minimum: 4 }),
];
const names = (list: Item[]) => list.map((i) => i.name);

test('search is case- and accent-insensitive and matches name or SKU, all terms required', () => {
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, query: 'CAFE' })), ['Café en grano']);
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, query: 'box-0' })), ['Supply boxes']);
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, query: 'supply  boxes' })), ['Supply boxes']);
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, query: 'supply water' })), []);
});

test('status, unit, and low-stock filters combine; archived items are never low stock', () => {
  assert.deepEqual(names(filterItems(items, DEFAULT_FILTER)), ['Café en grano', 'Supply boxes', 'Water']);
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, status: 'archived' })), ['Old labels']);
  assert.equal(filterItems(items, { ...DEFAULT_FILTER, status: 'all' }).length, 4);
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, unit: 'kg' })), ['Café en grano']);
  assert.deepEqual(names(filterItems(items, { ...DEFAULT_FILTER, lowOnly: true, status: 'all' })), ['Café en grano', 'Water']);
});

test('filters round-trip through URL params and unknown values fall back to defaults', () => {
  const filter = { query: 'box', status: 'all', unit: 'kg', lowOnly: true } as const;
  assert.deepEqual(filterFromParams(filterToParams(filter)), filter);
  assert.deepEqual(filterFromParams(new URLSearchParams('status=deleted&unit=tons&low=yes')), DEFAULT_FILTER);
  assert.equal(filterToParams(DEFAULT_FILTER).toString(), '');
});

test('export file names are ASCII slugs; import text that is not JSON or not an export is refused', () => {
  assert.equal(slugify('Almacén  Central / Norte'), 'almacen-central-norte');
  assert.equal(slugify('¡¿?!'), 'workspace');
  assert.deepEqual(parseImportText('{not json'), { ok: false, error: { code: 'import.notJson' } });
  assert.deepEqual(parseImportText('{"format":"something-else"}'), { ok: false, error: { code: 'import.format' } });
});
