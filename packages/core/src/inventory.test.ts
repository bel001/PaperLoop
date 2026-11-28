import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyOperation,
  createInitialRevision,
  createNextRevision,
  EMPTY_STATE,
  MAX_QUANTITY,
  parseQuantityInput,
  sequentialIdGenerator,
  summarize,
  validateQuantity,
  type InventoryState,
  type ItemId,
  type Operation,
} from './index.ts';

const ids = sequentialIdGenerator('unit');
const boxId = 'itm_box-000001' as ItemId;
const create = (quantity: number, unit: 'box' | 'kg' = 'box', id = boxId): Operation => ({
  type: 'item.created',
  item: { id, name: '  Supply   boxes ', sku: 'SB-1', unit, minimum: 2 },
  initialQuantity: quantity,
});
const adjust = (direction: 'add' | 'remove', amount: number, id = boxId): Operation => ({
  type: 'stock.adjusted',
  itemId: id,
  direction,
  amount,
  reason: direction === 'add' ? 'received' : 'issued',
  note: '',
});
const must = (state: InventoryState, op: Operation): InventoryState => {
  const r = applyOperation(state, op);
  assert.ok(r.ok, `expected success, got ${r.ok ? '' : r.error.code}`);
  return r.value;
};

test('validateQuantity rejects every invalid number class', () => {
  const cases: [unknown, string | null][] = [
    [0, null],
    [10, null],
    [MAX_QUANTITY, null],
    [-1, 'quantity.negative'],
    [1.5, 'quantity.notInteger'],
    [Number.NaN, 'quantity.notFinite'],
    [Number.POSITIVE_INFINITY, 'quantity.notFinite'],
    [Number.MAX_SAFE_INTEGER + 1, 'quantity.tooLarge'],
    [MAX_QUANTITY + 1, 'quantity.tooLarge'],
    ['3', 'quantity.notNumber'],
  ];
  for (const [value, code] of cases) assert.equal(validateQuantity(value, { allowZero: true }), code, String(value));
  assert.equal(validateQuantity(0, { allowZero: false }), 'quantity.zero');
});

test('parseQuantityInput accepts digits and does not coerce exponents', () => {
  assert.equal(parseQuantityInput(' 12 '), 12);
  assert.ok(Number.isNaN(parseQuantityInput('1e3')));
  assert.ok(Number.isNaN(parseQuantityInput('')));
  assert.equal(parseQuantityInput('2,5'), 2.5);
  assert.equal(parseQuantityInput('-4'), -4);
  // Thousands separators are ambiguous across locales ("1,000" vs "1.000"):
  // they must never be read as 1.
  assert.ok(Number.isNaN(parseQuantityInput('1,000')));
  assert.ok(Number.isNaN(parseQuantityInput('1.000')));
  assert.ok(Number.isNaN(parseQuantityInput('2.0')));
  assert.equal(parseQuantityInput('-1.5'), -1.5);
});

test('reference scenario: 10 boxes, remove 7, removing 6 more is rejected', () => {
  let state = must(EMPTY_STATE, create(10));
  state = must(state, adjust('remove', 7));
  assert.equal(state.items[boxId]?.quantity, 3);
  const rejected = applyOperation(state, adjust('remove', 6));
  assert.deepEqual(rejected, { ok: false, error: { code: 'stock.insufficient', details: { available: 3, requested: 6 } } });
  assert.equal(state.items[boxId]?.quantity, 3);
});

test('names are normalized and validated', () => {
  const state = must(EMPTY_STATE, create(1));
  assert.equal(state.items[boxId]?.name, 'Supply boxes');
  const blank = applyOperation(EMPTY_STATE, { ...create(1), item: { ...(create(1) as { item: object }).item, name: '   ' } } as Operation);
  assert.equal(blank.ok ? '' : blank.error.code, 'name.empty');
});

test('changing the unit of an item that has stock is rejected', () => {
  const state = must(EMPTY_STATE, create(5));
  const r = applyOperation(state, { type: 'item.updated', itemId: boxId, changes: { unit: 'kg' } });
  assert.equal(r.ok ? '' : r.error.code, 'unit.changeWithStock');
  const empty = must(must(EMPTY_STATE, create(0)), { type: 'item.updated', itemId: boxId, changes: { unit: 'kg' } });
  assert.equal(empty.items[boxId]?.unit, 'kg');
});

test('archived items cannot be adjusted and can be restored', () => {
  let state = must(EMPTY_STATE, create(5));
  state = must(state, { type: 'item.archived', itemId: boxId });
  const r = applyOperation(state, adjust('add', 1));
  assert.equal(r.ok ? '' : r.error.code, 'item.archived');
  state = must(state, { type: 'item.restored', itemId: boxId });
  assert.equal(state.items[boxId]?.archived, false);
});

test('reasons must match the direction', () => {
  const state = must(EMPTY_STATE, create(5));
  const r = applyOperation(state, { ...adjust('add', 1), reason: 'issued' } as Operation);
  assert.equal(r.ok ? '' : r.error.code, 'reason.invalid');
});

test('summary groups totals by unit and never adds different units', () => {
  const kgId = 'itm_kg-000001' as ItemId;
  let state = must(EMPTY_STATE, create(10, 'box'));
  state = must(state, create(4, 'kg', kgId));
  state = must(state, adjust('remove', 9));
  const s = summarize(state);
  assert.deepEqual(s.totalsByUnit, [
    { unit: 'box', quantity: 1, items: 1 },
    { unit: 'kg', quantity: 4, items: 1 },
  ]);
  assert.deepEqual(s.lowStock.map((i) => i.id), [boxId]);
});

test('revisions chain parent, sequence, and keep the parent snapshot', () => {
  const ws = ids.workspace();
  const r0 = createInitialRevision(ws, { revisionId: ids.revision(), operationId: ids.operation(), createdAt: '2026-01-01T00:00:00.000Z' });
  const r1 = createNextRevision(r0, create(10), { revisionId: ids.revision(), operationId: ids.operation(), createdAt: '2026-01-01T00:00:01.000Z' });
  assert.ok(r1.ok);
  assert.equal(r1.value.parentId, r0.id);
  assert.equal(r1.value.sequence, 1);
  assert.deepEqual(r0.state, EMPTY_STATE);
  const again = createNextRevision(r1.value, { type: 'workspace.initialized' }, { revisionId: ids.revision(), operationId: ids.operation(), createdAt: '2026-01-01T00:00:02.000Z' });
  assert.equal(again.ok, false);
});
