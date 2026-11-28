import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createExport,
  createInitialRevision,
  createNextRevision,
  parseWorkspaceExport,
  sequentialIdGenerator,
  type ItemId,
  type Revision,
} from './index.ts';

function sample() {
  const ids = sequentialIdGenerator('ex');
  const ws = ids.workspace();
  const s = (n: number) => ({ revisionId: ids.revision(), operationId: ids.operation(), createdAt: `2026-01-01T00:00:0${n}.000Z` });
  const r0 = createInitialRevision(ws, s(0));
  const r1 = createNextRevision(r0, { type: 'item.created', item: { id: 'itm_box-000001' as ItemId, name: 'Boxes', sku: '', unit: 'box', minimum: 0 }, initialQuantity: 10 }, s(1));
  assert.ok(r1.ok);
  const revisions: Revision[] = [r0, r1.value];
  return JSON.parse(JSON.stringify(createExport({ id: ws, name: 'Demo', createdAt: r0.createdAt }, revisions, '2026-01-02T00:00:00.000Z')));
}

test('a valid export parses', () => {
  assert.equal(parseWorkspaceExport(sample()).ok, true);
});

test('import rejects wrong format, version, extra keys, broken chains, and wrong current revision', () => {
  const code = (v: unknown) => {
    const r = parseWorkspaceExport(v);
    return r.ok ? 'ok' : r.error.code;
  };
  assert.equal(code(null), 'import.format');
  assert.equal(code({ ...sample(), format: 'other' }), 'import.format');
  // Phase 04 added version 2; versions 1 and 2 are accepted, anything else is not.
  assert.equal(code({ ...sample(), version: 3 }), 'import.version');
  assert.equal(code({ ...sample(), extra: true }), 'import.shape');

  const reordered = sample();
  reordered.revisions.reverse();
  assert.equal(code(reordered), 'import.chain');

  const wrongParent = sample();
  wrongParent.revisions[1].parentId = 'rev_unknown-0000';
  assert.equal(code(wrongParent), 'import.chain');

  const negative = sample();
  negative.revisions[1].state.items['itm_box-000001'].quantity = -1;
  negative.revisions[1].operation.initialQuantity = -1;
  assert.equal(code(negative), 'import.replay');

  const current = sample();
  current.currentRevisionId = current.revisions[0].id;
  assert.equal(code(current), 'import.currentRevision');

  const script = sample();
  script.revisions[1].operation.item.unit = '<script>';
  assert.equal(code(script), 'import.shape');
});
