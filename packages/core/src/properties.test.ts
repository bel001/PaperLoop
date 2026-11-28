// Property-based tests (fast-check). Seeds are fixed so every run is
// reproducible; a failure prints the seed, path, and shrunk counterexample.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  ADD_REASONS,
  applyOperation,
  canonicalJson,
  createExport,
  createInitialRevision,
  createNextRevision,
  deepEqual,
  EMPTY_STATE,
  MAX_QUANTITY,
  parseWorkspaceExport,
  remapExport,
  REMOVE_REASONS,
  sequentialIdGenerator,
  UNIT_CODES,
  type InventoryState,
  type ItemId,
  type Operation,
  type Revision,
} from './index.ts';

export const SEED = 20261128;
const RUNS = 300;
const settings = { seed: SEED, numRuns: RUNS } as const;

const ITEM_IDS = ['itm_alpha-0001', 'itm_bravo-0002', 'itm_charlie-03'] as ItemId[];

/** Valid and deliberately invalid numbers. */
const anyNumber = fc.oneof(
  { weight: 6, arbitrary: fc.integer({ min: 0, max: 50 }) },
  { weight: 1, arbitrary: fc.integer({ min: -50, max: -1 }) },
  { weight: 1, arbitrary: fc.double({ min: -100, max: 100, noNaN: true }) },
  { weight: 1, arbitrary: fc.constantFrom(Number.NaN, Infinity, -Infinity, -0, MAX_QUANTITY, MAX_QUANTITY + 1, Number.MAX_SAFE_INTEGER + 2) },
);
const itemId = fc.constantFrom(...ITEM_IDS);

const operation: fc.Arbitrary<Operation> = fc.oneof(
  fc.record({
    type: fc.constant('item.created' as const),
    item: fc.record({
      id: itemId,
      name: fc.oneof(fc.constantFrom('Boxes', 'Water', '  Rice  ', ''), fc.string({ maxLength: 8 })),
      sku: fc.constantFrom('', 'A-1'),
      unit: fc.constantFrom(...UNIT_CODES),
      minimum: anyNumber,
    }),
    initialQuantity: anyNumber,
  }),
  fc
    .record({ itemId, direction: fc.constantFrom('add' as const, 'remove' as const), amount: anyNumber })
    .chain((r) =>
      fc.record({
        type: fc.constant('stock.adjusted' as const),
        itemId: fc.constant(r.itemId),
        direction: fc.constant(r.direction),
        amount: fc.constant(r.amount),
        reason: fc.constantFrom(...(r.direction === 'add' ? ADD_REASONS : REMOVE_REASONS), 'issued', 'received'),
        note: fc.constantFrom('', 'note'),
      }),
    ),
  fc.record({ type: fc.constantFrom('item.archived' as const, 'item.restored' as const), itemId }),
  fc.record({
    type: fc.constant('item.updated' as const),
    itemId,
    changes: fc.record({ minimum: anyNumber, unit: fc.constantFrom(...UNIT_CODES) }, { requiredKeys: [] }),
  }),
);
const operations = fc.array(operation, { minLength: 1, maxLength: 40 });

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

const quantitiesAreValid = (state: InventoryState) =>
  Object.values(state.items).every((i) => Number.isSafeInteger(i.quantity) && i.quantity >= 0 && !Object.is(i.quantity, -0));

test('P1: quantities are never negative, fractional, or unsafe after any sequence', () => {
  fc.assert(
    fc.property(operations, (ops) => {
      let state = EMPTY_STATE;
      for (const op of ops) {
        const r = applyOperation(state, op);
        if (r.ok) state = r.value;
        assert.ok(quantitiesAreValid(state));
      }
    }),
    settings,
  );
});

test('P2: successful adjustments change the quantity by exactly the amount; add then remove restores it', () => {
  fc.assert(
    fc.property(operations, fc.integer({ min: 1, max: 1000 }), (ops, amount) => {
      let state = EMPTY_STATE;
      for (const op of ops) {
        const before = op.type === 'stock.adjusted' ? state.items[op.itemId]?.quantity : undefined;
        const r = applyOperation(state, op);
        if (r.ok && op.type === 'stock.adjusted' && before !== undefined) {
          const after = r.value.items[op.itemId]?.quantity;
          assert.equal(after, op.direction === 'add' ? before + op.amount : before - op.amount);
        }
        if (r.ok) state = r.value;
      }
      for (const item of Object.values(state.items).filter((i) => !i.archived)) {
        const added = applyOperation(state, { type: 'stock.adjusted', itemId: item.id, direction: 'add', amount, reason: 'received', note: '' });
        // Counterexample found by this property (seed 20261128): an item created
        // at exactly MAX_QUANTITY cannot take one more unit. The domain must
        // reject that with quantity.tooLarge instead of exceeding the bound.
        if (item.quantity + amount > MAX_QUANTITY) {
          assert.equal(added.ok ? 'ok' : added.error.code, 'quantity.tooLarge');
          continue;
        }
        assert.ok(added.ok);
        const removed = applyOperation(added.value, { type: 'stock.adjusted', itemId: item.id, direction: 'remove', amount, reason: 'issued', note: '' });
        assert.ok(removed.ok);
        assert.ok(deepEqual(removed.value, state));
      }
    }),
    settings,
  );
});

test('P3: a rejected operation leaves the (deep-frozen) input state unchanged', () => {
  fc.assert(
    fc.property(operations, (ops) => {
      let state: InventoryState = deepFreeze(EMPTY_STATE);
      for (const op of ops) {
        const snapshot = canonicalJson(state);
        const r = applyOperation(state, op);
        assert.equal(canonicalJson(state), snapshot);
        if (r.ok) state = deepFreeze(r.value);
      }
    }),
    settings,
  );
});

/** Builds a revision chain, keeping only successful operations. */
function buildChain(ops: readonly Operation[], seed: string): Revision[] {
  const ids = sequentialIdGenerator(seed);
  const ws = ids.workspace();
  let clock = Date.UTC(2026, 0, 1);
  const stamp = () => ({ revisionId: ids.revision(), operationId: ids.operation(), createdAt: new Date((clock += 1000)).toISOString() });
  const chain: Revision[] = [deepFreeze(createInitialRevision(ws, stamp()))];
  for (const op of ops) {
    const next = createNextRevision(chain[chain.length - 1]!, op, stamp());
    if (next.ok) chain.push(deepFreeze(next.value));
  }
  return chain;
}

test('P4: committing later revisions never changes earlier snapshots', () => {
  fc.assert(
    fc.property(operations, operations, (first, second) => {
      const chain = buildChain(first, 'p4');
      const before = chain.map((r) => canonicalJson(r));
      let head = chain[chain.length - 1]!;
      for (const op of second) {
        const next = createNextRevision(head, op, { revisionId: `rev_more-${head.sequence + 1}` as never, operationId: `op_more-${head.sequence + 1}` as never, createdAt: '2026-06-01T00:00:00.000Z' });
        if (next.ok) head = deepFreeze(next.value);
      }
      assert.deepEqual(chain.map((r) => canonicalJson(r)), before);
    }),
    settings,
  );
});

test('P5: identical inputs and ID sequences produce identical revision chains', () => {
  fc.assert(
    fc.property(operations, (ops) => {
      assert.equal(canonicalJson(buildChain(ops, 'det')), canonicalJson(buildChain(ops, 'det')));
    }),
    settings,
  );
});

test('P9: export → validate → import as copy → export preserves states and operations', () => {
  fc.assert(
    fc.property(operations, (ops) => {
      const chain = buildChain(ops, 'p9');
      const meta = { id: chain[0]!.workspaceId, name: 'Test', createdAt: chain[0]!.createdAt };
      const exported = JSON.parse(JSON.stringify(createExport(meta, chain, '2026-02-01T00:00:00.000Z')));
      const parsed = parseWorkspaceExport(exported);
      assert.ok(parsed.ok, parsed.ok ? '' : `${parsed.error.code} at ${parsed.error.at}`);
      const copy = remapExport(parsed.value, sequentialIdGenerator('copy'), 'Copy');
      const reparsed = parseWorkspaceExport(JSON.parse(JSON.stringify(copy)));
      assert.ok(reparsed.ok);
      assert.notEqual(copy.workspace.id, meta.id);
      assert.deepEqual(
        reparsed.value.revisions.map((r) => canonicalJson([r.operation, r.state])),
        chain.map((r) => canonicalJson([r.operation, r.state])),
      );
    }),
    settings,
  );
});

test('P10: any tampered snapshot quantity is detected by the import replay', () => {
  fc.assert(
    fc.property(operations, fc.nat(), fc.integer({ min: 1, max: 5 }), (ops, pick, bump) => {
      const chain = buildChain(ops, 'p10');
      const withItems = chain.map((r, i) => [r, i] as const).filter(([r]) => Object.keys(r.state.items).length > 0);
      fc.pre(withItems.length > 0);
      const [target, index] = withItems[pick % withItems.length]!;
      const exported = JSON.parse(JSON.stringify(createExport({ id: chain[0]!.workspaceId, name: 'T', createdAt: chain[0]!.createdAt }, chain, '2026-02-01T00:00:00.000Z')));
      const key = Object.keys(target.state.items)[0]!;
      exported.revisions[index].state.items[key].quantity += bump;
      const parsed = parseWorkspaceExport(exported);
      assert.equal(parsed.ok, false);
    }),
    settings,
  );
});
