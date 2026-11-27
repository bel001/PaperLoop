import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRODUCT_NAME, TAGLINES } from './identity.ts';

test('product identity is defined for both locales', () => {
  assert.equal(PRODUCT_NAME, 'PaperLoop');
  assert.deepEqual(Object.keys(TAGLINES).sort(), ['en', 'es']);
  for (const locale of ['en', 'es'] as const) {
    assert.ok(TAGLINES[locale].brand.length > 0);
    assert.ok(TAGLINES[locale].marketing.length > 0);
  }
});
