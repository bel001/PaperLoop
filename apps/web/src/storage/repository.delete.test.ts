// Permanent deletion and import collisions on revision IDs.

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalJson, parseWorkspaceExport, sequentialIdGenerator, type ItemId, type WorkspaceExport } from '@paperloop/core';
import { openDatabase, workspaceOwnedTables } from './db.ts';
import { createRepository } from './repository.ts';

let clock = Date.UTC(2026, 0, 1);
const now = () => new Date((clock += 1000)).toISOString();
let counter = 0;
const setup = () => {
  const db = openDatabase(`delete-${++counter}`);
  return { db, repo: createRepository({ db, ids: sequentialIdGenerator(`d${counter}`), now }) };
};
const BOX = 'itm_box-000001' as ItemId;

test('only an archived workspace can be deleted, with its exact name, and other workspaces are untouched', async () => {
  const { db, repo } = setup();
  const a = await repo.createWorkspace('Keep me', [
    { type: 'item.created', item: { id: BOX, name: 'Boxes', sku: '', unit: 'box', minimum: 0 }, initialQuantity: 3 },
  ]);
  const b = await repo.createWorkspace('Delete me', [
    { type: 'item.created', item: { id: BOX, name: 'Boxes', sku: '', unit: 'box', minimum: 0 }, initialQuantity: 5 },
  ]);
  assert.ok(a.ok && b.ok);
  const keepBefore = canonicalJson(await repo.listRevisions(a.value.id));

  assert.deepEqual(await repo.deleteWorkspace(b.value.id, 'Delete me'), { ok: false, error: { code: 'workspace.notArchived' } });
  assert.ok((await repo.setWorkspaceArchived(b.value.id, true)).ok);
  assert.deepEqual(await repo.deleteWorkspace(b.value.id, 'Delete'), { ok: false, error: { code: 'workspace.confirmMismatch' } });
  assert.equal((await repo.listRevisions(b.value.id)).length, 2);

  assert.ok((await repo.deleteWorkspace(b.value.id, ' Delete me ')).ok);
  assert.equal(await db.workspaces.get(b.value.id), undefined);
  assert.equal((await repo.listRevisions(b.value.id)).length, 0);
  assert.equal(canonicalJson(await repo.listRevisions(a.value.id)), keepBefore);
});

test('schema guard: every table except workspaces is indexed by workspaceId, so deletion can find its records', () => {
  const db = openDatabase(`schema-${++counter}`);
  const others = db.tables.filter((table) => table.name !== 'workspaces');
  assert.ok(others.length > 0);
  for (const table of others) assert.ok(table.schema.idxByName['workspaceId'], `${table.name} needs a workspaceId index`);
  assert.deepEqual(
    workspaceOwnedTables(db).map((table) => table.name),
    others.map((table) => table.name),
  );
});

test('deletion also clears tables added by a later schema version (no orphaned documents)', async () => {
  // Simulates a future schema: a documents table keyed to workspaces.
  const db = openDatabase(`future-${++counter}`);
  db.version(2).stores({ documents: 'id, workspaceId' });
  const repo = createRepository({ db, ids: sequentialIdGenerator(`f${counter}`), now });
  const a = await repo.createWorkspace('Doomed');
  const b = await repo.createWorkspace('Survivor');
  assert.ok(a.ok && b.ok);
  const documents = db.table('documents');
  await documents.bulkAdd([
    { id: 'doc_a1', workspaceId: a.value.id },
    { id: 'doc_a2', workspaceId: a.value.id },
    { id: 'doc_b1', workspaceId: b.value.id },
  ]);
  assert.ok((await repo.setWorkspaceArchived(a.value.id, true)).ok);
  assert.ok((await repo.deleteWorkspace(a.value.id, 'Doomed')).ok);
  assert.deepEqual((await documents.toArray()).map((d: { id: string }) => d.id), ['doc_b1']);
  assert.equal(await db.revisions.where('workspaceId').equals(a.value.id).count(), 0);
  assert.equal(await db.revisions.where('workspaceId').equals(b.value.id).count(), 1);
  assert.ok(await db.workspaces.get(b.value.id));
});

test('a deletion that fails part-way changes nothing', async () => {
  const db = openDatabase(`fail-${++counter}`);
  db.version(2).stores({ documents: 'id, workspaceId' });
  const repo = createRepository({ db, ids: sequentialIdGenerator(`x${counter}`), now });
  const ws = await repo.createWorkspace('Kept');
  assert.ok(ws.ok);
  await db.table('documents').add({ id: 'doc_1', workspaceId: ws.value.id });
  assert.ok((await repo.setWorkspaceArchived(ws.value.id, true)).ok);
  // Make the last step (removing the workspace record) fail inside the transaction.
  db.workspaces.hook('deleting', () => {
    throw new Error('injected failure');
  });
  const result = await repo.deleteWorkspace(ws.value.id, 'Kept');
  assert.equal(result.ok, false);
  assert.ok(await db.workspaces.get(ws.value.id));
  assert.equal(await db.table('documents').count(), 1);
  assert.equal(await db.revisions.where('workspaceId').equals(ws.value.id).count(), 1);
});

test('an import whose revision IDs already exist is refused as existing, even under a new workspace ID', async () => {
  const { db, repo } = setup();
  const ws = await repo.createWorkspace('Source');
  assert.ok(ws.ok);
  const exported = await repo.exportWorkspace(ws.value.id);
  assert.ok(exported.ok);
  // A crafted file: new workspace ID everywhere, but the same revision IDs.
  const otherId = 'ws_other-000001' as WorkspaceExport['workspace']['id'];
  const crafted: WorkspaceExport = {
    ...exported.value,
    workspace: { ...exported.value.workspace, id: otherId },
    revisions: exported.value.revisions.map((revision) => ({ ...revision, workspaceId: otherId })),
  };
  const parsed = parseWorkspaceExport(JSON.parse(JSON.stringify(crafted)));
  assert.ok(parsed.ok, 'the crafted file is structurally valid');
  const before = { workspaces: await db.workspaces.count(), revisions: canonicalJson(await db.revisions.toArray()) };
  assert.deepEqual(await repo.importWorkspace(parsed.value, 'original'), { ok: false, error: { code: 'workspace.exists' } });
  assert.equal(await db.workspaces.count(), before.workspaces);
  assert.equal(canonicalJson(await db.revisions.toArray()), before.revisions);
});
