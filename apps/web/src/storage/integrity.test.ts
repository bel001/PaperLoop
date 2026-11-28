// Regression tests: every failed, stale, duplicate, or invalid operation
// leaves all six tables exactly as they were. A snapshot of the whole
// database is compared before and after each attempt.

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  canonicalJson,
  changeKey,
  fingerprintOf,
  parseSubmission,
  sequentialIdGenerator,
  type BatchId,
  type Decision,
  type DocumentChange,
  type DocumentCheckout,
  type ItemId,
  type MergeAppliedOperation,
  type RevisionId,
} from '@paperloop/core';
import { openDatabase, type PaperLoopDb } from './db.ts';
import { createRepository, type Repository } from './repository.ts';

const SEED = 20261204;
let counter = 0;
let clock = Date.UTC(2026, 11, 5);
const now = () => new Date((clock += 1000)).toISOString();

function setup(name = `integrity-${++counter}`) {
  const db = openDatabase(name);
  const repo = createRepository({ db, ids: sequentialIdGenerator(`i${counter}`), now });
  return { db, repo, name };
}

const must = <T>(r: { ok: true; value: T } | { ok: false; error: unknown }): T => {
  if (!r.ok) throw new Error(JSON.stringify(r.error));
  return r.value;
};

const payload = (c: DocumentCheckout, changes: readonly DocumentChange[], note = '') => ({
  documentId: c.documentId,
  branchId: c.branchId,
  workspaceId: c.workspaceId,
  baseRevisionId: c.baseRevisionId,
  schemaVersion: 1,
  entryMethod: 'manual',
  changes,
  note,
});

/** All six tables, every record, in a canonical text form. */
async function snapshot(db: PaperLoopDb): Promise<string> {
  assert.equal(db.tables.length, 6);
  const tables = await Promise.all(db.tables.map(async (t) => [t.name, await t.toArray()] as const));
  return canonicalJson(tables);
}

const BOXES = 'itm_food-boxes-01' as ItemId;

/** 10 food boxes, documents A (7) and B (6) in the draft batch, and an open document C. */
async function world(repo: Repository, db: PaperLoopDb) {
  const ws = must(
    await repo.createWorkspace('Food bank', [
      { type: 'item.created', item: { id: BOXES, name: 'Food boxes', sku: 'BOX', unit: 'box', minimum: 0 }, initialQuantity: 10 },
    ]),
  );
  const checkout = async () => must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [BOXES], locale: 'en' }));
  const a = await checkout();
  const b = await checkout();
  const c = await checkout();
  must(await repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: BOXES, amount: 7 }]), { addToBatch: true }));
  must(await repo.submitDocument(ws.id, payload(b, [{ kind: 'withdraw', itemId: BOXES, amount: 6 }]), { addToBatch: true }));
  const batch = (await db.batches.toArray()).find((x) => x.status === 'draft')!;
  const other = must(await repo.createWorkspace('Other site'));
  return { ws, a, b, c, batch, other };
}

type Attempt = readonly [label: string, run: () => Promise<{ ok: boolean; error?: { code: string }; value?: unknown }>, expected: string];

/** Runs each attempt and checks its result code and that the database did not change. */
async function expectNoChange(db: PaperLoopDb, attempts: readonly Attempt[]) {
  for (const [label, run, expected] of attempts) {
    const before = await snapshot(db);
    const result = await run();
    const code = result.ok ? `ok:${(result.value as { status?: string } | undefined)?.status ?? ''}` : result.error?.code;
    assert.equal(code, expected, label);
    assert.equal(await snapshot(db), before, `${label}: the database changed`);
  }
}

test('integrity: failed, invalid, and duplicate operations before a merge change none of the six tables', async () => {
  const { db, repo } = setup();
  const { ws, a, c, batch, other } = await world(repo, db);
  const current = (await db.workspaces.get(ws.id))!.currentRevisionId;
  const foreignBase = (await db.workspaces.get(other.id))!.currentRevisionId;
  const fakeMerge = { type: 'merge.applied', batchId: 'bat_fake-000001' as BatchId, sources: [], effects: [] } as MergeAppliedOperation;

  await expectNoChange(db, [
    ['duplicate submission (same content)', () => repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: BOXES, amount: 7 }]), { addToBatch: true }), 'ok:duplicate'],
    ['different content for a submitted document', () => repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: BOXES, amount: 1 }]), { addToBatch: true }), 'submission.payloadMismatch'],
    ['malformed payload', () => repo.submitDocument(ws.id, { documentId: 'nope' }, { addToBatch: false }), 'submission.shape'],
    ['unknown document', () => repo.submitDocument(ws.id, { ...payload(c, []), documentId: 'doc_unknown-00001' }, { addToBatch: false }), 'document.unknown'],
    ['document of another workspace', () => repo.submitDocument(other.id, payload(c, []), { addToBatch: false }), 'document.crossWorkspace'],
    ['wrong branch identity', () => repo.submitDocument(ws.id, { ...payload(c, []), branchId: 'br_wrong-000001' }, { addToBatch: false }), 'submission.identityMismatch'],
    ['item not on the document', () => repo.submitDocument(ws.id, payload(c, [{ kind: 'add', itemId: 'itm_other-000001' as ItemId, amount: 1 }]), { addToBatch: false }), 'submission.itemNotInDocument'],
    ['negative quantity', () => repo.submitDocument(ws.id, payload(c, [{ kind: 'withdraw', itemId: BOXES, amount: -2 }]), { addToBatch: false }), 'quantity.negative'],
    ['unresolved shortage', () => repo.confirmMerge(batch.id, current, {}), 'merge.notReady'],
    [
      'invalid allocation 7 + 6',
      () => repo.confirmMerge(batch.id, current, { [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 7 }, [changeKey(batch.documentIds.find((d) => d !== a.documentId)!, 0)]: { action: 'allocate', amount: 6 } }),
      'merge.notReady',
    ],
    ['stale expected revision', () => repo.confirmMerge(batch.id, foreignBase, {}), 'merge.stale'],
    ['unknown batch', () => repo.confirmMerge('bat_unknown-00001' as BatchId, current, {}), 'batch.notFound'],
    ['checkout with no items', () => repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: current, itemIds: [], locale: 'en' }), 'checkout.noItems'],
    ['checkout from another workspace revision', () => repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: foreignBase, itemIds: [BOXES], locale: 'en' }), 'base.missing'],
    ['checkout from an unknown revision', () => repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: 'rev_unknown-00001' as RevisionId, itemIds: [BOXES], locale: 'en' }), 'base.missing'],
    ['cancel a submitted document', () => repo.cancelDocument(a.documentId), 'document.notOpen'],
    ['batch an open document', () => repo.addToBatch(ws.id, [c.documentId]), 'document.notPending'],
    ['merge operation outside the review flow', () => repo.commitOperation(ws.id, current, fakeMerge), 'operation.invalid'],
    ['remove from an unknown batch', () => repo.removeFromBatch('bat_unknown-00001' as BatchId, a.documentId), 'batch.notFound'],
  ]);
});

test('integrity: after a merge, re-confirming, editing the batch, and resubmitting change nothing', async () => {
  const { db, repo, name } = setup();
  const { ws, a, b, c, batch } = await world(repo, db);
  const reviewed = (await db.workspaces.get(ws.id))!.currentRevisionId;
  const decisions = {
    [changeKey(a.documentId, 0)]: { action: 'allocate' as const, amount: 6 },
    [changeKey(b.documentId, 0)]: { action: 'allocate' as const, amount: 4 },
  };
  must(await repo.confirmMerge(batch.id, reviewed, decisions));
  const merged = (await db.workspaces.get(ws.id))!.currentRevisionId;
  // A second tab (another connection) that reviewed the same batch.
  const tab2 = createRepository({ db: openDatabase(name), ids: sequentialIdGenerator('tab2'), now });

  await expectNoChange(db, [
    ['confirm the same batch again', () => repo.confirmMerge(batch.id, merged, decisions), 'batch.notDraft'],
    ['another tab confirms with the old revision', () => tab2.confirmMerge(batch.id, reviewed, decisions), 'batch.notDraft'],
    ['save decisions on a merged batch', () => repo.saveDecisions(batch.id, {}), 'batch.notDraft'],
    ['discard a merged batch', () => repo.discardBatch(batch.id), 'batch.notDraft'],
    ['remove a document from a merged batch', () => repo.removeFromBatch(batch.id, a.documentId), 'batch.notDraft'],
    ['resubmit merged document, same content', () => repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: BOXES, amount: 7 }]), { addToBatch: true }), 'ok:duplicate'],
    ['resubmit merged document, different content', () => tab2.submitDocument(ws.id, payload(b, [{ kind: 'withdraw', itemId: BOXES, amount: 2 }]), { addToBatch: true }), 'submission.payloadMismatch'],
    ['batch a merged document again', () => repo.addToBatch(ws.id, [a.documentId]), 'document.notPending'],
  ]);

  must(await repo.setWorkspaceArchived(ws.id, true));
  await expectNoChange(db, [
    ['submit on an archived workspace', () => repo.submitDocument(ws.id, payload(c, [{ kind: 'add', itemId: BOXES, amount: 1 }]), { addToBatch: true }), 'workspace.archived'],
    ['create a checkout on an archived workspace', () => repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: merged, itemIds: [BOXES], locale: 'en' }), 'workspace.archived'],
    ['cancel on an archived workspace', () => repo.cancelDocument(c.documentId), 'workspace.archived'],
  ]);
});

test('integrity: duplicates are decided by stored canonical content, even with a tampered stored fingerprint', async () => {
  const { db, repo } = setup();
  const { ws, a } = await world(repo, db);
  const checkout = (await db.checkouts.get(a.documentId))!;
  const different = payload(a, [{ kind: 'withdraw', itemId: BOXES, amount: 5 }]);
  const parsed = parseSubmission(checkout, different);
  assert.ok(parsed.ok);
  // Simulate a collision: the stored fingerprint equals the different payload's fingerprint.
  await db.submissions.update(a.documentId, { fingerprint: fingerprintOf(parsed.value) });
  await expectNoChange(db, [
    ['different content, matching fingerprint', () => repo.submitDocument(ws.id, different, { addToBatch: true }), 'submission.payloadMismatch'],
    ['same content, mismatching fingerprint', () => repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: BOXES, amount: 7 }]), { addToBatch: true }), 'ok:duplicate'],
  ]);
});

const decisionArb = fc.oneof(
  fc.constant<Decision | null>(null),
  fc.constant<Decision>({ action: 'accept' }),
  fc.integer({ min: -1, max: 8 }).map<Decision>((amount) => ({ action: 'allocate', amount })),
  fc.integer({ min: 0, max: 8 }).map<Decision>((amount) => ({ action: 'allocate', amount, reason: 'Shortage' })),
  fc.constant<Decision>({ action: 'reject', reason: 'Not needed' }),
  fc.constant<Decision>({ action: 'reject', reason: '' }),
);

test('P18 (property): a confirmation either commits exactly one conserving revision or changes nothing', async () => {
  let run = 0;
  await fc.assert(
    fc.asyncProperty(decisionArb, decisionArb, fc.boolean(), async (da, db_, stale) => {
      const { db, repo } = setup(`p18-${++run}-${++counter}`);
      const { ws, a, b, batch } = await world(repo, db);
      const reviewed = (await db.workspaces.get(ws.id))!.currentRevisionId;
      if (stale) {
        must(await repo.commitOperation(ws.id, reviewed, { type: 'stock.adjusted', itemId: BOXES, direction: 'remove', amount: 1, reason: 'issued', note: '' }));
      }
      const decisions: Record<string, Decision> = {};
      if (da) decisions[changeKey(a.documentId, 0)] = da;
      if (db_) decisions[changeKey(b.documentId, 0)] = db_;
      const before = await snapshot(db);
      const revisionsBefore = await db.revisions.count();
      const result = await repo.confirmMerge(batch.id, reviewed, decisions);
      if (!result.ok) {
        assert.ok(['merge.notReady', 'merge.stale'].includes(result.error.code), result.error.code);
        if (stale) assert.equal(result.error.code, 'merge.stale');
        assert.equal(await snapshot(db), before);
        db.close();
        return;
      }
      assert.equal(stale, false);
      assert.equal(await db.revisions.count(), revisionsBefore + 1);
      const op = result.value.operation as MergeAppliedOperation;
      let allocated = 0;
      for (const source of op.sources) {
        const outcome = source.outcomes[0]!;
        if (outcome.status === 'applied' && 'amount' in outcome) allocated += outcome.amount;
      }
      assert.ok(allocated <= 10);
      assert.equal(result.value.state.items[BOXES]?.quantity, 10 - allocated);
      assert.equal((await db.workspaces.get(ws.id))!.currentRevisionId, result.value.id);
      assert.equal((await db.batches.get(batch.id))!.status, 'merged');
      for (const id of [a.documentId, b.documentId]) assert.ok(['merged', 'rejected'].includes((await db.checkouts.get(id))!.status));
      db.close();
    }),
    { seed: SEED, numRuns: 40 },
  );
});
