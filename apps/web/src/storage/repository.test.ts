// Persistence integration tests on fake-indexeddb (in-memory IndexedDB).
// Two Dexie connections to the same database name simulate two browser tabs.

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import {
  canonicalJson,
  parseWorkspaceExport,
  sequentialIdGenerator,
  type ItemId,
  type Operation,
  type RevisionId,
  type WorkspaceId,
} from '@paperloop/core';
import { openDatabase, type PaperLoopDb } from './db.ts';
import { createRepository, type Repository } from './repository.ts';

const SEED = 20261128;
let dbCounter = 0;
let clock = Date.UTC(2026, 0, 1);
const now = () => new Date((clock += 1000)).toISOString();

function setup(name = `test-${++dbCounter}`, seed = name) {
  const db = openDatabase(name);
  const repo = createRepository({ db, ids: sequentialIdGenerator(seed), now });
  return { db, repo, name };
}

const BOX = 'itm_box-000001' as ItemId;
const createBoxes = (quantity: number): Operation => ({
  type: 'item.created',
  item: { id: BOX, name: 'Supply boxes', sku: '', unit: 'box', minimum: 0 },
  initialQuantity: quantity,
});
const remove = (amount: number): Operation => ({ type: 'stock.adjusted', itemId: BOX, direction: 'remove', amount, reason: 'issued', note: '' });

async function current(db: PaperLoopDb, id: WorkspaceId) {
  const ws = await db.workspaces.get(id);
  assert.ok(ws);
  const rev = await db.revisions.get(ws.currentRevisionId);
  assert.ok(rev);
  return { ws, rev, count: await db.revisions.where('workspaceId').equals(id).count() };
}

async function newWorkspace(repo: Repository, name = 'Warehouse') {
  const created = await repo.createWorkspace(name);
  assert.ok(created.ok);
  return created.value;
}

test('a new workspace has an immutable initial revision and a consistent pointer', async () => {
  const { db, repo } = setup();
  const ws = await newWorkspace(repo, '  Main   warehouse ');
  const { rev, count } = await current(db, ws.id);
  assert.equal(ws.name, 'Main warehouse');
  assert.equal(rev.sequence, 0);
  assert.equal(rev.parentId, null);
  assert.equal(count, 1);
});

test('seed operations become revisions in the same transaction; an invalid seed creates nothing', async () => {
  const { db, repo } = setup();
  const seeded = await repo.createWorkspace('Example', [createBoxes(10)]);
  assert.ok(seeded.ok);
  const { rev, count } = await current(db, seeded.value.id);
  assert.equal(rev.sequence, 1);
  assert.equal(rev.state.items[BOX]?.quantity, 10);
  assert.equal(count, 2);

  const workspacesBefore = await db.workspaces.count();
  const revisionsBefore = await db.revisions.count();
  const invalid = await repo.createWorkspace('Broken', [createBoxes(10), remove(11)]);
  assert.equal(invalid.ok, false);
  assert.equal(!invalid.ok && invalid.error.code, 'stock.insufficient');
  assert.equal(await db.workspaces.count(), workspacesBefore);
  assert.equal(await db.revisions.count(), revisionsBefore);
});

test('reference flow: 10 boxes, remove 7, removing 6 more is rejected and nothing changes', async () => {
  const { db, repo } = setup();
  const ws = await newWorkspace(repo);
  const r1 = await repo.commitOperation(ws.id, ws.currentRevisionId, createBoxes(10));
  assert.ok(r1.ok);
  const r2 = await repo.commitOperation(ws.id, r1.value.id, remove(7));
  assert.ok(r2.ok);
  const before = await current(db, ws.id);
  assert.equal(before.rev.state.items[BOX]?.quantity, 3);

  const r3 = await repo.commitOperation(ws.id, r2.value.id, remove(6));
  assert.deepEqual(r3, { ok: false, error: { code: 'stock.insufficient', details: { available: 3, requested: 6 } } });
  const after = await current(db, ws.id);
  assert.equal(after.count, before.count);
  assert.equal(after.ws.currentRevisionId, before.ws.currentRevisionId);
  assert.equal(after.rev.state.items[BOX]?.quantity, 3);
});

test('two tabs: a write based on a stale revision is rejected', async () => {
  const name = `tabs-${++dbCounter}`;
  const tabA = setup(name, 'tabA');
  const tabB = { db: openDatabase(name), repo: createRepository({ db: openDatabase(name), ids: sequentialIdGenerator('tabB'), now }) };
  const ws = await newWorkspace(tabA.repo);
  const seenByBoth = ws.currentRevisionId;

  const a = await tabA.repo.commitOperation(ws.id, seenByBoth, createBoxes(10));
  assert.ok(a.ok);
  const b = await tabB.repo.commitOperation(ws.id, seenByBoth, createBoxes(99));
  assert.deepEqual(b, { ok: false, error: { code: 'revision.stale' } });

  const state = await current(tabB.db, ws.id);
  assert.equal(state.ws.currentRevisionId, a.value.id);
  assert.equal(state.rev.state.items[BOX]?.quantity, 10);
  assert.equal(state.count, 2);
});

test('two tabs writing at the same time: exactly one commit wins', async () => {
  const name = `race-${++dbCounter}`;
  const tabA = setup(name, 'raceA');
  const tabB = createRepository({ db: openDatabase(name), ids: sequentialIdGenerator('raceB'), now });
  const ws = await newWorkspace(tabA.repo);
  const results = await Promise.all([
    tabA.repo.commitOperation(ws.id, ws.currentRevisionId, createBoxes(1)),
    tabB.commitOperation(ws.id, ws.currentRevisionId, createBoxes(2)),
  ]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.deepEqual(results.find((r) => !r.ok), { ok: false, error: { code: 'revision.stale' } });
  assert.equal((await current(tabA.db, ws.id)).count, 2);
});

test('P8: a failure injected after the revision write rolls back the whole transaction', async () => {
  const db = openDatabase(`fault-${++dbCounter}`);
  const ids = sequentialIdGenerator('fault');
  const ok = createRepository({ db, ids, now });
  const failing = createRepository({
    db,
    ids,
    now,
    faults: {
      afterRevisionWrite: () => {
        throw new Error('simulated crash');
      },
    },
  });
  const ws = await newWorkspace(ok);
  const before = await current(db, ws.id);
  const r = await failing.commitOperation(ws.id, ws.currentRevisionId, createBoxes(10));
  assert.deepEqual(r, { ok: false, error: { code: 'storage.failed' } });
  const after = await current(db, ws.id);
  assert.equal(after.count, before.count);
  assert.equal(after.ws.currentRevisionId, before.ws.currentRevisionId);
});

test('P6 + P7 (property): workspaces stay isolated and stale writes never change anything', async () => {
  const amounts = fc.array(fc.record({ direction: fc.constantFrom('add' as const, 'remove' as const), amount: fc.integer({ min: -2, max: 12 }), stale: fc.boolean() }), {
    minLength: 1,
    maxLength: 12,
  });
  let run = 0;
  await fc.assert(
    fc.asyncProperty(amounts, async (steps) => {
      const { db, repo } = setup(`prop-${++run}-${++dbCounter}`);
      const a = await newWorkspace(repo, 'A');
      const b = await newWorkspace(repo, 'B');
      const bFirst = await repo.commitOperation(b.id, b.currentRevisionId, createBoxes(5));
      assert.ok(bFirst.ok);
      const bBefore = canonicalJson(await repo.listRevisions(b.id));

      let head: RevisionId = a.currentRevisionId;
      const start = await repo.commitOperation(a.id, head, createBoxes(5));
      assert.ok(start.ok);
      const previous: RevisionId = head;
      head = start.value.id;
      for (const step of steps) {
        const op: Operation = { type: 'stock.adjusted', itemId: BOX, direction: step.direction, amount: step.amount, reason: step.direction === 'add' ? 'received' : 'issued', note: '' };
        const before = await current(db, a.id);
        const r = await repo.commitOperation(a.id, step.stale ? previous : head, op);
        const after = await current(db, a.id);
        if (step.stale) {
          assert.deepEqual(r, { ok: false, error: { code: 'revision.stale' } });
        }
        if (r.ok) {
          head = r.value.id;
          assert.equal(after.count, before.count + 1);
        } else {
          assert.equal(after.count, before.count);
          assert.equal(after.ws.currentRevisionId, before.ws.currentRevisionId);
        }
        assert.ok((after.rev.state.items[BOX]?.quantity ?? 0) >= 0);
      }
      assert.equal(canonicalJson(await repo.listRevisions(b.id)), bBefore);
      db.close();
    }),
    { seed: SEED, numRuns: 25 },
  );
});

test('import never replaces: same ID is refused, a copy gets new IDs, the original is untouched', async () => {
  const { db, repo } = setup();
  const ws = await newWorkspace(repo, 'Original');
  const r1 = await repo.commitOperation(ws.id, ws.currentRevisionId, createBoxes(10));
  assert.ok(r1.ok);
  const exported = await repo.exportWorkspace(ws.id);
  assert.ok(exported.ok);
  const parsed = parseWorkspaceExport(JSON.parse(JSON.stringify(exported.value)));
  assert.ok(parsed.ok);
  const originalBefore = canonicalJson(await repo.listRevisions(ws.id));

  const same = await repo.importWorkspace(parsed.value, 'original');
  assert.deepEqual(same, { ok: false, error: { code: 'workspace.exists' } });

  const copy = await repo.importWorkspace(parsed.value, 'copy', 'Original (copy)');
  assert.ok(copy.ok);
  assert.notEqual(copy.value.id, ws.id);
  assert.equal(copy.value.importedFrom, ws.id);
  const copied = await current(db, copy.value.id);
  assert.equal(copied.rev.state.items[BOX]?.quantity, 10);
  assert.equal(canonicalJson(await repo.listRevisions(ws.id)), originalBefore);
  assert.equal((await db.workspaces.count()), 2);

  // Into an empty database the original IDs are kept.
  const other = setup();
  const restored = await other.repo.importWorkspace(parsed.value, 'original');
  assert.ok(restored.ok);
  assert.equal(restored.value.id, ws.id);
});

test('archived workspaces reject inventory changes; renaming validates the name', async () => {
  const { repo } = setup();
  const ws = await newWorkspace(repo);
  assert.deepEqual(await repo.renameWorkspace(ws.id, '   '), { ok: false, error: { code: 'workspace.nameEmpty' } });
  assert.ok((await repo.setWorkspaceArchived(ws.id, true)).ok);
  assert.deepEqual(await repo.commitOperation(ws.id, ws.currentRevisionId, createBoxes(1)), { ok: false, error: { code: 'workspace.archived' } });
});
