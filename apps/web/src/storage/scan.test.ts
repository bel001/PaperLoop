// Phase 05 persistence: scanned submissions go through the production
// repository and merge engine. Readings come from the real mark interpreter
// fed with measured-style fractions; rescans and mismatching rescans leave
// all six tables unchanged. (The image pipeline itself is tested in
// packages/vision on synthetic images and in the browser walkthrough.)

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalJson, changeKey, parseWorkspaceExport, sequentialIdGenerator, type DocumentCheckout, type ItemId, type MergeAppliedOperation } from '@paperloop/core';
import { bubbleId, encodeQrPayload, readMarks } from '@paperloop/documents';
import { buildScanSubmission, fieldKey, identify, initialValue } from '../features/scanner/scan-model.ts';
import { openDatabase, type PaperLoopDb } from './db.ts';
import { createRepository } from './repository.ts';

let counter = 0;
let clock = Date.UTC(2026, 11, 5);
const now = () => new Date((clock += 1000)).toISOString();
const must = <T>(r: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
};
const snapshot = async (db: PaperLoopDb) => canonicalJson(await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const)));
const BOXES = 'itm_food-boxes-01' as ItemId;

/** Fractions as the recognizer reports them: units-row bubble `digit` filled, the rest near blank. */
function fractionsFor(checkout: DocumentCheckout, withdraw: number, extra: Record<string, number> = {}) {
  const map = new Map<string, number>();
  for (let line = 0; line < checkout.lines.length; line++) {
    for (const f of ['withdraw', 'add'] as const) for (const p of [100, 10, 1] as const) for (let d = 0; d <= 9; d++) map.set(bubbleId(line, f, p, d), 0.03);
  }
  map.set(bubbleId(0, 'withdraw', 1, withdraw), 0.92);
  for (const [k, v] of Object.entries(extra)) map.set(k, v);
  return map;
}

function scanOf(checkout: DocumentCheckout, fractions: Map<string, number>, sha: string, overrides: Record<string, string> = {}) {
  const readings = readMarks(checkout.lines, fractions);
  const values = { ...Object.fromEntries(readings.map((r) => [fieldKey(r), initialValue(r)])), ...overrides };
  const meta = { imageSha256: sha.repeat(64), capturedAt: now(), source: 'camera' as const, qr: encodeQrPayload(checkout), quality: 'good' as const };
  return { readings, built: buildScanSubmission(checkout, readings, values, meta, '') };
}

test('reference scenario from scans: shortage of 3, unchanged until confirmed, 6 + 4, evidence kept, rescans write nothing', async () => {
  const db = openDatabase(`scan-${++counter}`);
  const repo = createRepository({ db, ids: sequentialIdGenerator(`s${counter}`), now });
  const ws = must(
    await repo.createWorkspace('Food bank', [{ type: 'item.created', item: { id: BOXES, name: 'Food boxes', sku: 'BOX', unit: 'box', minimum: 0 }, initialQuantity: 10 }]),
  );
  const a = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [BOXES], locale: 'en' }));
  const b = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [BOXES], locale: 'es' }));
  assert.notEqual(encodeQrPayload(a), encodeQrPayload(b));
  const checkouts = await db.checkouts.toArray();
  assert.equal((identify(encodeQrPayload(a), checkouts) as { checkout: DocumentCheckout }).checkout.documentId, a.documentId);

  // A reads 7. B's units row is unclear (a stray mark), and a person confirms 6.
  const scanA = scanOf(a, fractionsFor(a, 7), '1');
  const scanB = scanOf(b, fractionsFor(b, 6, { [bubbleId(0, 'withdraw', 1, 8)]: 0.3 }), '2', { [`${BOXES}:withdraw`]: '6' });
  assert.deepEqual(scanA.readings.map((r) => [r.status, r.value]), [['read', 7], ['empty', 0]]);
  assert.equal(scanB.readings[0]!.status, 'unclear');
  assert.ok(scanA.built.ok && scanB.built.ok);
  assert.equal(must(await repo.submitDocument(ws.id, scanA.built.payload, { addToBatch: true })).status, 'recorded');
  assert.equal(must(await repo.submitDocument(ws.id, scanB.built.payload, { addToBatch: true })).status, 'recorded');
  const storedB = await db.submissions.get(b.documentId);
  assert.equal(storedB?.entryMethod, 'scan');
  assert.equal(storedB?.scan?.corrected, true);
  assert.deepEqual(storedB?.changes, [{ kind: 'withdraw', itemId: BOXES, amount: 6 }]);

  // Combined shortage; confirming without decisions writes nothing.
  const batch = (await db.batches.toArray()).find((x) => x.status === 'draft')!;
  const before = await snapshot(db);
  const failed = await repo.confirmMerge(batch.id, ws.currentRevisionId, {});
  assert.equal(failed.ok, false);
  assert.equal(await snapshot(db), before);

  const decisions = {
    [changeKey(a.documentId, 0)]: { action: 'allocate' as const, amount: 6, reason: 'Shortage' },
    [changeKey(b.documentId, 0)]: { action: 'allocate' as const, amount: 4, reason: 'Shortage' },
  };
  const merged = must(await repo.confirmMerge(batch.id, ws.currentRevisionId, decisions));
  const rev = (await db.revisions.get(merged.id))!;
  assert.equal(rev.state.items[BOXES]?.quantity, 0);
  const op = rev.operation as MergeAppliedOperation;
  const byDoc = Object.fromEntries(op.sources.map((s) => [s.documentId, s]));
  assert.deepEqual(byDoc[a.documentId]?.changes, [{ kind: 'withdraw', itemId: BOXES, amount: 7 }]);
  assert.deepEqual(byDoc[b.documentId]?.scan, storedB?.scan);
  assert.equal(byDoc[a.documentId]?.scan?.imageSha256, '1'.repeat(64));

  // Rescans: same marks from new photos are duplicates; a different reading is refused.
  const afterMerge = await snapshot(db);
  const again = scanOf(a, fractionsFor(a, 7), '3');
  assert.ok(again.built.ok);
  assert.equal(must(await repo.submitDocument(ws.id, again.built.payload, { addToBatch: true })).status, 'duplicate');
  const againB = scanOf(b, fractionsFor(b, 6), '4');
  assert.ok(againB.built.ok);
  assert.equal(must(await repo.submitDocument(ws.id, againB.built.payload, { addToBatch: true })).status, 'duplicate');
  const different = scanOf(a, fractionsFor(a, 9), '5');
  assert.ok(different.built.ok);
  const refused = await repo.submitDocument(ws.id, different.built.payload, { addToBatch: true });
  assert.deepEqual(refused.ok ? 'ok' : refused.error.code, 'submission.payloadMismatch');
  assert.equal(await snapshot(db), afterMerge);

  const exported = must(await repo.exportWorkspace(ws.id));
  assert.ok(parseWorkspaceExport(JSON.parse(JSON.stringify(exported))).ok);
  db.close();
});

test('unclear fields block submission until a person enters a value', () => {
  const c = { documentId: 'doc_x-000001', branchId: 'br_x-000001', workspaceId: 'ws_x-000001', baseRevisionId: 'rev_x-000001', lines: [{ itemId: BOXES, name: 'B', sku: '', unit: 'box', quantity: 1, minimum: 0 }] } as unknown as DocumentCheckout;
  const { built } = scanOf(c, fractionsFor(c, 4, { [bubbleId(0, 'withdraw', 1, 5)]: 0.9 }), '6');
  assert.deepEqual(built, { ok: false, missing: [`${BOXES}:withdraw`] });
  const { built: typed } = scanOf(c, fractionsFor(c, 4), '6', { [`${BOXES}:add`]: '1000' });
  assert.deepEqual(typed, { ok: false, missing: [`${BOXES}:add`] });
});

test('QR identification refuses foreign, tampered, and cancelled documents', () => {
  const c = { documentId: 'doc_x-000001', branchId: 'br_x-000001', workspaceId: 'ws_x-000001', baseRevisionId: 'rev_x-000001', status: 'open', lines: [] } as unknown as DocumentCheckout;
  const qr = encodeQrPayload(c);
  assert.ok(identify(qr, [c]).ok);
  const code = (r: ReturnType<typeof identify>) => (r.ok ? 'ok' : r.error.code);
  assert.equal(code(identify('https://example.com', [c])), 'qr.format');
  assert.equal(code(identify(qr, [])), 'document.unknown');
  assert.equal(code(identify(qr, [{ ...c, baseRevisionId: 'rev_y-000001' } as DocumentCheckout])), 'qr.mismatch');
  assert.equal(code(identify(qr, [{ ...c, status: 'cancelled' } as DocumentCheckout])), 'document.cancelled');
});
