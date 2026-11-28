// Phase 04 persistence tests on fake-indexeddb: migration from a genuine
// Phase 03 database, failed upgrades, atomic and concurrent confirmations,
// idempotent submissions, export/import, and deletion without orphans.

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import Dexie from 'dexie';
import {
  canonicalJson,
  changeKey,
  parseWorkspaceExport,
  sequentialIdGenerator,
  type DocumentChange,
  type DocumentCheckout,
  type ItemId,
  type MergeAppliedOperation,
  type Revision,
  type WorkspaceId,
} from '@paperloop/core';
import { openDatabase, SCHEMA_V1, SCHEMA_VERSION, workspaceOwnedTables, type PaperLoopDb } from './db.ts';
import { toAppError } from './errors.ts';
import { createRepository, type Repository } from './repository.ts';

let counter = 0;
let clock = Date.UTC(2026, 11, 4);
const now = () => new Date((clock += 1000)).toISOString();
function setup(name = `docs-${++counter}`, faults?: { afterRevisionWrite?: () => void }) {
  const db = openDatabase(name);
  const repo = createRepository({ db, ids: sequentialIdGenerator(`d${counter}`), now, ...(faults ? { faults } : {}) });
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

/** A workspace with 10 food boxes and two documents asking for 7 and 6. */
async function referenceSetup(repo: Repository) {
  const boxes = 'itm_food-boxes-01' as ItemId;
  const ws = must(
    await repo.createWorkspace('Food bank', [
      { type: 'item.created', item: { id: boxes, name: 'Food boxes', sku: 'BOX', unit: 'box', minimum: 0 }, initialQuantity: 10 },
    ]),
  );
  const a = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [boxes], locale: 'en' }));
  const b = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [boxes], locale: 'es' }));
  const sa = must(await repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]), { addToBatch: true }));
  const sb = must(await repo.submitDocument(ws.id, payload(b, [{ kind: 'withdraw', itemId: boxes, amount: 6 }]), { addToBatch: true }));
  assert.equal(sa.status, 'recorded');
  assert.equal(sb.status, 'recorded');
  return { ws, boxes, a, b };
}

async function quantity(db: PaperLoopDb, ws: WorkspaceId, item: ItemId) {
  const record = await db.workspaces.get(ws);
  const rev = await db.revisions.get(record!.currentRevisionId);
  return { quantity: rev!.state.items[item]?.quantity, revisionId: record!.currentRevisionId, revisions: await db.revisions.where('workspaceId').equals(ws).count() };
}

test('migration: a genuine Phase 03 (version 1) database opens as version 2 with every record unchanged', async () => {
  const fixture = JSON.parse(await readFile(new URL('./fixtures/phase03-database.json', import.meta.url), 'utf8'));
  const name = `migrate-${++counter}`;
  // Recreate the database exactly as the Phase 03 app stored it.
  const v1 = new Dexie(name);
  v1.version(1).stores(SCHEMA_V1);
  await v1.table('workspaces').bulkAdd(fixture.workspaces);
  await v1.table('revisions').bulkAdd(fixture.revisions);
  assert.equal(v1.verno, 1);
  v1.close();

  const db = openDatabase(name);
  await db.open();
  assert.equal(db.verno, SCHEMA_VERSION);
  assert.equal(canonicalJson(await db.workspaces.toArray()), canonicalJson(fixture.workspaces));
  assert.equal(canonicalJson(await db.revisions.toArray()), canonicalJson(fixture.revisions));
  for (const table of ['checkouts', 'submissions', 'batches', 'resolutions'] as const) assert.equal(await db[table].count(), 0);

  // The migrated history exports and imports under the strict v2 validator.
  const repo = createRepository({ db, ids: sequentialIdGenerator('mig'), now });
  const active = fixture.workspaces.find((w: { archived: number }) => w.archived === 0);
  const exported = must(await repo.exportWorkspace(active.id));
  assert.ok(parseWorkspaceExport(JSON.parse(JSON.stringify(exported))).ok);
  // And new Phase 04 work runs on top of it.
  const item = Object.keys((await db.revisions.get(active.currentRevisionId))!.state.items)[0] as ItemId;
  const doc = must(await repo.createDocumentCheckout({ workspaceId: active.id, baseRevisionId: active.currentRevisionId, itemIds: [item], locale: 'en' }));
  assert.equal(doc.status, 'open');
  db.close();
});

test('migration failure: an upgrade that throws leaves the version 1 database and its data intact', async () => {
  const fixture = JSON.parse(await readFile(new URL('./fixtures/phase03-database.json', import.meta.url), 'utf8'));
  const name = `migrate-fail-${++counter}`;
  const v1 = new Dexie(name);
  v1.version(1).stores(SCHEMA_V1);
  await v1.table('workspaces').bulkAdd(fixture.workspaces);
  await v1.table('revisions').bulkAdd(fixture.revisions);
  v1.close();

  const failing = openDatabase(name, {
    onUpgradeToV2: () => {
      throw new Error('injected upgrade failure');
    },
  });
  const opened = await failing.open().then(
    () => null,
    (error: unknown) => error,
  );
  assert.ok(opened, 'open must fail');
  assert.equal(toAppError(opened).code, 'storage.upgradeFailed');
  failing.close();

  // Still version 1, still all data: nothing was deleted or reset.
  const check = new Dexie(name);
  check.version(1).stores(SCHEMA_V1);
  await check.open();
  assert.equal(check.verno, 1);
  assert.equal(await check.table('revisions').count(), fixture.revisions.length);
  assert.equal(canonicalJson(await check.table('workspaces').toArray()), canonicalJson(fixture.workspaces));
  check.close();

  // A later, working upgrade succeeds on the same database.
  const db = openDatabase(name);
  await db.open();
  assert.equal(db.verno, SCHEMA_VERSION);
  assert.equal(await db.revisions.count(), fixture.revisions.length);
  db.close();
});

test('schema v2: every table except workspaces is owned through a workspaceId index', () => {
  const db = openDatabase(`schema-${++counter}`);
  const owned = workspaceOwnedTables(db).map((t) => t.name).sort();
  assert.deepEqual(owned, ['batches', 'checkouts', 'resolutions', 'revisions', 'submissions']);
});

test('reference scenario through the repository: conflict, invalid 7+6, valid 6+4, provenance, no reapply', async () => {
  const { db, repo } = setup();
  const { ws, boxes, a, b } = await referenceSetup(repo);
  const batch = (await db.batches.where('workspaceId').equals(ws.id).toArray())[0]!;
  assert.deepEqual(batch.documentIds, [a.documentId, b.documentId].sort());
  const before = await quantity(db, ws.id, boxes);
  assert.equal(before.quantity, 10);

  // Unresolved: nothing is applied.
  const unresolved = await repo.confirmMerge(batch.id, before.revisionId, {});
  assert.equal(!unresolved.ok && unresolved.error.code, 'merge.notReady');
  // Invalid allocation 7 + 6.
  const invalid = await repo.confirmMerge(batch.id, before.revisionId, {
    [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 7 },
    [changeKey(b.documentId, 0)]: { action: 'allocate', amount: 6 },
  });
  assert.equal(!invalid.ok && invalid.error.code, 'merge.notReady');
  assert.deepEqual(await quantity(db, ws.id, boxes), before);
  assert.equal((await db.checkouts.get(a.documentId))?.status, 'submitted');

  // Valid 6 + 4.
  const decisions = {
    [changeKey(a.documentId, 0)]: { action: 'allocate' as const, amount: 6 },
    [changeKey(b.documentId, 0)]: { action: 'allocate' as const, amount: 4 },
  };
  must(await repo.saveDecisions(batch.id, decisions));
  const merged = must(await repo.confirmMerge(batch.id, before.revisionId, decisions));
  const after = await quantity(db, ws.id, boxes);
  assert.equal(after.quantity, 0);
  assert.equal(after.revisions, before.revisions + 1);
  assert.equal(merged.parentId, before.revisionId);
  const op = merged.operation as MergeAppliedOperation;
  assert.deepEqual(
    op.sources.map((s) => [s.documentId, s.branchId, s.changes[0], s.outcomes[0]]),
    [
      [a.documentId, a.branchId, { kind: 'withdraw', itemId: boxes, amount: 7 }, { status: 'applied', amount: 6 }],
      [b.documentId, b.branchId, { kind: 'withdraw', itemId: boxes, amount: 6 }, { status: 'applied', amount: 4 }],
    ].sort((x, y) => String(x[0]).localeCompare(String(y[0]))),
  );
  assert.equal((await db.checkouts.get(a.documentId))?.status, 'merged');
  assert.equal((await db.checkouts.get(b.documentId))?.mergedRevisionId, merged.id);
  assert.equal((await db.batches.get(batch.id))?.status, 'merged');
  assert.equal((await db.resolutions.get(batch.id))?.revisionId, merged.id);
  // The original submissions are unchanged.
  assert.deepEqual((await db.submissions.get(a.documentId))?.changes, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);

  // Never applied again: same payload is a duplicate, the batch is closed, no new batch accepts them.
  const resend = must(await repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]), { addToBatch: true }));
  assert.equal(resend.status, 'duplicate');
  const different = await repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 1 }]), { addToBatch: true });
  assert.equal(!different.ok && different.error.code, 'submission.payloadMismatch');
  const reconfirm = await repo.confirmMerge(batch.id, merged.id, decisions);
  assert.equal(!reconfirm.ok && reconfirm.error.code, 'batch.notDraft');
  const rebatch = await repo.addToBatch(ws.id, [a.documentId]);
  assert.equal(!rebatch.ok && rebatch.error.code, 'document.notPending');
  assert.equal((await quantity(db, ws.id, boxes)).revisions, after.revisions);
});

test('duplicate pending submissions write nothing; cancelled documents refuse submissions', async () => {
  const { db, repo } = setup();
  const boxes = 'itm_dup-boxes-001' as ItemId;
  const ws = must(await repo.createWorkspace('Dup', [{ type: 'item.created', item: { id: boxes, name: 'Boxes', sku: '', unit: 'box', minimum: 0 }, initialQuantity: 5 }]));
  const a = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [boxes], locale: 'en' }));
  must(await repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 2 }]), { addToBatch: false }));
  const snapshot = canonicalJson([await db.submissions.toArray(), await db.checkouts.toArray(), await db.batches.toArray()]);
  const again = must(await repo.submitDocument(ws.id, payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 2 }]), { addToBatch: true }));
  assert.equal(again.status, 'duplicate');
  assert.equal(canonicalJson([await db.submissions.toArray(), await db.checkouts.toArray(), await db.batches.toArray()]), snapshot);

  const c = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: ws.currentRevisionId, itemIds: [boxes], locale: 'en' }));
  must(await repo.cancelDocument(c.documentId));
  const late = await repo.submitDocument(ws.id, payload(c, []), { addToBatch: false });
  assert.equal(!late.ok && late.error.code, 'document.cancelled');

  // Cross-workspace: a document of another workspace cannot be submitted here.
  const other = must(await repo.createWorkspace('Other'));
  const cross = await repo.submitDocument(other.id, payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 2 }]), { addToBatch: false });
  assert.equal(!cross.ok && cross.error.code, 'document.crossWorkspace');
  const unknown = await repo.submitDocument(ws.id, { ...payload(a, []), documentId: 'doc_unknown-0001' }, { addToBatch: false });
  assert.equal(!unknown.ok && unknown.error.code, 'document.unknown');
});

test('stale plans and concurrent confirmations: exactly one tab wins, the other writes nothing', async () => {
  const name = `concurrent-${++counter}`;
  const tab1 = setup(name, undefined);
  const tab2 = { db: openDatabase(name), repo: null as unknown as Repository };
  tab2.repo = createRepository({ db: tab2.db, ids: sequentialIdGenerator('tab2'), now });
  const { ws, boxes, a, b } = await referenceSetup(tab1.repo);
  const batch = (await tab1.db.batches.toArray())[0]!;
  const { revisionId } = await quantity(tab1.db, ws.id, boxes);
  const decisions = {
    [changeKey(a.documentId, 0)]: { action: 'allocate' as const, amount: 6 },
    [changeKey(b.documentId, 0)]: { action: 'allocate' as const, amount: 4 },
  };
  const results = await Promise.all([tab1.repo.confirmMerge(batch.id, revisionId, decisions), tab2.repo.confirmMerge(batch.id, revisionId, decisions)]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  const loser = results.find((r) => !r.ok);
  assert.ok(loser && !loser.ok && ['batch.notDraft', 'merge.stale', 'revision.stale'].includes(loser.error.code), JSON.stringify(loser));
  const after = await quantity(tab1.db, ws.id, boxes);
  assert.equal(after.quantity, 0);
  assert.equal(after.revisions, 3);

  // A digital change after review makes the reviewed plan stale.
  const { repo, db } = setup();
  const s = await referenceSetup(repo);
  const sBatch = (await db.batches.toArray())[0]!;
  const reviewed = (await quantity(db, s.ws.id, s.boxes)).revisionId;
  must(await repo.commitOperation(s.ws.id, reviewed, { type: 'stock.adjusted', itemId: s.boxes, direction: 'remove', amount: 1, reason: 'issued', note: '' }));
  const stale = await repo.confirmMerge(sBatch.id, reviewed, {
    [changeKey(s.a.documentId, 0)]: { action: 'allocate', amount: 6 },
    [changeKey(s.b.documentId, 0)]: { action: 'allocate', amount: 4 },
  });
  assert.equal(!stale.ok && stale.error.code, 'merge.stale');
  assert.equal((await quantity(db, s.ws.id, s.boxes)).quantity, 9);
  assert.equal((await db.checkouts.get(s.a.documentId))?.status, 'submitted');
});

test('atomic rollback: a failure after the revision write leaves revisions, documents, and batch unchanged', async () => {
  let fail = false;
  const { db, repo } = setup(`rollback-${++counter}`, {
    afterRevisionWrite: () => {
      if (fail) throw new Error('injected');
    },
  });
  const { ws, boxes, a, b } = await referenceSetup(repo);
  const batch = (await db.batches.toArray())[0]!;
  const before = canonicalJson([await db.revisions.toArray(), await db.workspaces.toArray(), await db.checkouts.toArray(), await db.batches.toArray(), await db.resolutions.toArray()]);
  const { revisionId } = await quantity(db, ws.id, boxes);
  fail = true;
  const result = await repo.confirmMerge(batch.id, revisionId, {
    [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 6 },
    [changeKey(b.documentId, 0)]: { action: 'allocate', amount: 4 },
  });
  assert.equal(result.ok, false);
  assert.equal(canonicalJson([await db.revisions.toArray(), await db.workspaces.toArray(), await db.checkouts.toArray(), await db.batches.toArray(), await db.resolutions.toArray()]), before);
});

test('export v2 and import: as original refuses existing IDs, as a copy remaps everything; deletion leaves no orphans', async () => {
  const { db, repo } = setup();
  const { ws, boxes, a, b } = await referenceSetup(repo);
  const batch = (await db.batches.toArray())[0]!;
  const { revisionId } = await quantity(db, ws.id, boxes);
  must(
    await repo.confirmMerge(batch.id, revisionId, {
      [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 6 },
      [changeKey(b.documentId, 0)]: { action: 'allocate', amount: 4 },
    }),
  );
  const pendingDoc = must(await repo.createDocumentCheckout({ workspaceId: ws.id, baseRevisionId: (await db.workspaces.get(ws.id))!.currentRevisionId, itemIds: [boxes], locale: 'en' }));
  must(await repo.submitDocument(ws.id, payload(pendingDoc, [{ kind: 'add', itemId: boxes, amount: 5 }]), { addToBatch: true }));

  const exported = must(await repo.exportWorkspace(ws.id));
  assert.equal(exported.version, 2);
  assert.equal(exported.documents.checkouts.length, 3);
  const parsed = parseWorkspaceExport(JSON.parse(JSON.stringify(exported)));
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.error));

  const same = await repo.importWorkspace(parsed.value, 'original');
  assert.equal(!same.ok && same.error.code, 'workspace.exists');
  const copy = must(await repo.importWorkspace(parsed.value, 'copy', 'Food bank (copy)'));
  const copiedCheckouts = await db.checkouts.where('workspaceId').equals(copy.id).toArray();
  assert.equal(copiedCheckouts.length, 3);
  assert.ok(copiedCheckouts.every((c) => c.documentId !== a.documentId && c.documentId !== b.documentId));
  assert.deepEqual(copiedCheckouts.map((c) => c.status).sort(), ['merged', 'merged', 'submitted']);
  const reexport = must(await repo.exportWorkspace(copy.id));
  assert.ok(parseWorkspaceExport(JSON.parse(JSON.stringify(reexport))).ok);
  // The pending copy document is in the copy's draft batch and can still be merged there.
  const copyBatch = (await db.batches.where('workspaceId').equals(copy.id).toArray()).find((x) => x.status === 'draft')!;
  const copyRevision = (await db.workspaces.get(copy.id))!.currentRevisionId;
  const mergedCopy = must(await repo.confirmMerge(copyBatch.id, copyRevision, {}));
  assert.equal((mergedCopy as Revision).state.items[boxes]?.quantity, 5);
  assert.equal((await quantity(db, ws.id, boxes)).quantity, 0, 'the original is untouched');

  // Permanent deletion of the archived copy removes every owned record and nothing else.
  const counts = async () => Object.fromEntries(await Promise.all(workspaceOwnedTables(db).map(async (t) => [t.name, await t.count()])));
  const beforeDelete = await counts();
  const originalOnly = Object.fromEntries(await Promise.all(workspaceOwnedTables(db).map(async (t) => [t.name, await t.where('workspaceId').equals(ws.id).count()])));
  must(await repo.setWorkspaceArchived(copy.id, true));
  must(await repo.deleteWorkspace(copy.id, 'Food bank (copy)'));
  const afterDelete = await counts();
  assert.deepEqual(afterDelete, originalOnly);
  assert.notDeepEqual(afterDelete, beforeDelete);
  for (const t of workspaceOwnedTables(db)) assert.equal(await t.where('workspaceId').equals(copy.id).count(), 0, t.name);
});

test('a Phase 03 version 1 export imports into the version 2 database', async () => {
  const { repo, db } = setup();
  const text = await readFile(new URL('../../../../packages/core/src/fixtures/phase03-export.json', import.meta.url), 'utf8');
  const parsed = parseWorkspaceExport(JSON.parse(text));
  assert.ok(parsed.ok);
  const imported = must(await repo.importWorkspace(parsed.value, 'original'));
  assert.equal(await db.revisions.where('workspaceId').equals(imported.id).count(), parsed.value.revisions.length);
  assert.equal(await db.checkouts.count(), 0);
});
