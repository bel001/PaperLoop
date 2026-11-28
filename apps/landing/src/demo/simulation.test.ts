import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  INITIAL_STATE,
  clampRequest,
  evaluate,
  merge,
  reset,
  resolve,
  scan,
  setAllocation,
  setRequest,
  suggestAllocation,
  validateAllocation,
} from './simulation.ts';

test('reference scenario: 7 + 6 against 10 is a conflict with a shortage of 3', () => {
  assert.deepEqual(evaluate(10, { a: 7, b: 6 }), { total: 13, shortage: 3, conflict: true });
});

test('a conflict blocks automatic merging', () => {
  const scanned = scan(INITIAL_STATE);
  assert.equal(scanned.phase, 'scanned');
  assert.equal(merge(scanned), scanned);
});

test('manual resolution creates V2 only with a valid allocation', () => {
  const scanned = scan(INITIAL_STATE);
  const invalid = setAllocation(setAllocation(scanned, 'a', 7), 'b', 6);
  assert.deepEqual(validateAllocation(10, invalid.requests, invalid.allocation), ['exceedsStock']);
  assert.equal(resolve(invalid), invalid);

  const valid = setAllocation(setAllocation(scanned, 'a', 6), 'b', 4);
  const merged = resolve(valid);
  assert.equal(merged.phase, 'merged');
  assert.deepEqual(merged.revision, {
    id: 'V2',
    parent: 'V1',
    sources: ['DOC-A', 'DOC-B'],
    applied: { a: 6, b: 4 },
    remaining: 0,
    resolution: 'manual',
  });
});

test('allocation validation reports every rule it breaks', () => {
  assert.deepEqual(validateAllocation(10, { a: 7, b: 6 }, { a: 8, b: -1 }), ['negative', 'exceedsRequestA']);
  assert.deepEqual(validateAllocation(10, { a: 7, b: 6 }, { a: 7, b: 6.5 }), ['notWholeNumber', 'exceedsRequestB', 'exceedsStock']);
  assert.deepEqual(validateAllocation(10, { a: 7, b: 6 }, { a: 3, b: 3 }), []);
});

test('compatible requests merge automatically and report the remaining stock', () => {
  const edited = setRequest(setRequest(INITIAL_STATE, 'a', 4), 'b', 5);
  const merged = merge(scan(edited));
  assert.equal(merged.phase, 'merged');
  assert.equal(merged.revision?.remaining, 1);
  assert.equal(merged.revision?.resolution, 'automatic');
  assert.equal(resolve(scan(edited)).phase, 'scanned', 'no manual resolution without a conflict');
});

test('the boundary total equal to the stock is not a conflict', () => {
  assert.equal(evaluate(10, { a: 4, b: 6 }).conflict, false);
});

test('requests are clamped to whole numbers between 0 and 20 and locked after scanning', () => {
  assert.equal(clampRequest(-3), 0);
  assert.equal(clampRequest(25), 20);
  assert.equal(clampRequest(4.9), 4);
  assert.equal(clampRequest(Number.NaN), 0);
  const scanned = scan(INITIAL_STATE);
  assert.equal(setRequest(scanned, 'a', 1), scanned);
});

test('the suggested allocation is always valid and uses the whole stock', () => {
  for (let a = 0; a <= 20; a++) {
    for (let b = 0; b <= 20; b++) {
      const allocation = suggestAllocation(10, { a, b });
      assert.deepEqual(validateAllocation(10, { a, b }, allocation), [], `a=${a} b=${b}`);
      if (a + b > 10) assert.equal(allocation.a + allocation.b, 10);
    }
  }
});

test('reset restores the initial state and transitions are pure', () => {
  const before = JSON.stringify(INITIAL_STATE);
  resolve(setAllocation(scan(INITIAL_STATE), 'a', 5));
  assert.equal(JSON.stringify(INITIAL_STATE), before);
  assert.equal(reset(), INITIAL_STATE);
});
