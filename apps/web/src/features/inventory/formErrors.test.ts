import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldOf, readQuantity } from './formErrors.ts';

test('quantity text: digits only; everything else names the actual problem', () => {
  assert.deepEqual(readQuantity('12', false), { value: 12 });
  assert.deepEqual(readQuantity(' 0 ', true), { value: 0 });
  const code = (text: string, allowZero = false) => {
    const read = readQuantity(text, allowZero);
    return 'error' in read ? read.error.code : null;
  };
  assert.equal(code(''), 'quantity.notNumber');
  assert.equal(code('abc'), 'quantity.notNumber');
  assert.equal(code('1e3'), 'quantity.notNumber');
  assert.equal(code('Infinity'), 'quantity.notNumber');
  // Found while writing this test: "1,000" used to be read as 1 and accepted.
  assert.equal(code('1,000'), 'quantity.notNumber');
  assert.equal(code('1.000'), 'quantity.notNumber');
  assert.equal(code('1.5'), 'quantity.notInteger');
  assert.equal(code('-2'), 'quantity.negative');
  assert.equal(code('0'), 'quantity.zero');
  assert.equal(code('1000000000001'), 'quantity.tooLarge');
});

test('domain and storage errors are routed to the field that caused them', () => {
  assert.equal(fieldOf({ code: 'stock.insufficient', details: { available: 3, requested: 6 } }), 'amount');
  assert.equal(fieldOf({ code: 'quantity.tooLarge', details: { field: 'result' } }), 'amount');
  assert.equal(fieldOf({ code: 'quantity.negative', details: { field: 'minimum' } }), 'minimum');
  assert.equal(fieldOf({ code: 'name.tooLong' }), 'name');
  assert.equal(fieldOf({ code: 'unit.changeWithStock' }), 'unit');
  assert.equal(fieldOf({ code: 'revision.stale' }), null);
  assert.equal(fieldOf({ code: 'storage.quotaExceeded' }), null);
});
