// All writes go through this module. Every inventory change writes the new
// revision and moves the workspace pointer in ONE IndexedDB transaction, after
// checking that the caller's expected revision is still the current one.

import Dexie from 'dexie';
import {
  buildMergeOperation,
  createCheckout,
  createExport,
  createInitialRevision,
  createNextRevision,
  documentOutcome,
  isDocumentId,
  normalizeText,
  planMerge,
  receiveSubmission,
  remapExport,
  type BatchId,
  type Decisions,
  type DocumentCheckout,
  type DocumentId,
  type DocumentLocale,
  type IdGenerator,
  type ItemId,
  type MergeEntry,
  type MergeResolution,
  type Operation,
  type ReceiveResult,
  type Revision,
  type RevisionId,
  type ReviewBatch,
  type WorkspaceExport,
  type WorkspaceId,
} from '@paperloop/core';
import { workspaceOwnedTables, type PaperLoopDb, type WorkspaceRecord } from './db.ts';
import { AbortTransaction, toAppError, type AppError } from './errors.ts';

export const WORKSPACE_NAME_MAX = 80;

export type RepoResult<T> = { ok: true; value: T } | { ok: false; error: AppError };

export interface RepositoryDeps {
  readonly db: PaperLoopDb;
  readonly ids: IdGenerator;
  readonly now: () => string;
  /** Test-only fault injection: throws after the revision write, before the pointer update. */
  readonly faults?: { readonly afterRevisionWrite?: () => void };
}

const abort = (error: AppError): never => {
  throw new AbortTransaction(error);
};

async function run<T>(work: () => Promise<T>): Promise<RepoResult<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    return { ok: false, error: toAppError(error) };
  }
}

function checkName(name: string): string {
  const normalized = normalizeText(name);
  if (!normalized) abort({ code: 'workspace.nameEmpty' });
  if (normalized.length > WORKSPACE_NAME_MAX) abort({ code: 'workspace.nameTooLong', details: { max: WORKSPACE_NAME_MAX } });
  return normalized;
}

export function createRepository(deps: RepositoryDeps) {
  const { db, ids, now } = deps;

  const stamp = () => ({ revisionId: ids.revision(), operationId: ids.operation(), createdAt: now() });

  /**
   * Creates a workspace with its initial revision. Optional seed operations
   * (used by the example workspace) become revisions 1..n in the same
   * transaction, so either the whole workspace exists or nothing does.
   */
  async function createWorkspace(name: string, seed: readonly Operation[] = []): Promise<RepoResult<WorkspaceRecord>> {
    return run(() =>
      db.transaction('rw', db.workspaces, db.revisions, async () => {
        const cleanName = checkName(name);
        const id = ids.workspace();
        const revisions: Revision[] = [createInitialRevision(id, stamp())];
        for (const operation of seed) {
          const next = createNextRevision(revisions[revisions.length - 1]!, operation, stamp());
          if (!next.ok) return abort(next.error);
          revisions.push(next.value);
        }
        const first = revisions[0]!;
        const last = revisions[revisions.length - 1]!;
        const record: WorkspaceRecord = {
          id,
          name: cleanName,
          createdAt: first.createdAt,
          updatedAt: last.createdAt,
          archived: 0,
          currentRevisionId: last.id,
          importedFrom: null,
        };
        await db.revisions.bulkAdd(revisions);
        await db.workspaces.add(record);
        return record;
      }),
    );
  }

  async function renameWorkspace(id: WorkspaceId, name: string): Promise<RepoResult<void>> {
    return run(() =>
      db.transaction('rw', db.workspaces, async () => {
        const cleanName = checkName(name);
        const updated = await db.workspaces.update(id, { name: cleanName, updatedAt: now() });
        if (updated === 0) abort({ code: 'workspace.notFound' });
      }),
    );
  }

  /**
   * Permanently removes an archived workspace and its whole history. The
   * caller must pass the exact current name as confirmation.
   */
  async function deleteWorkspace(id: WorkspaceId, confirmName: string): Promise<RepoResult<void>> {
    // Every table except `workspaces` is keyed to a workspace through a
    // `workspaceId` index (enforced by db.test.ts). Deleting from all of them
    // in one transaction means records added by later schema versions
    // (documents, branches, conflicts) cannot be left orphaned.
    const owned = workspaceOwnedTables(db);
    return run(() =>
      db.transaction('rw', [db.workspaces, ...owned], async () => {
        const workspace = await db.workspaces.get(id);
        if (!workspace) return abort({ code: 'workspace.notFound' });
        if (!workspace.archived) return abort({ code: 'workspace.notArchived' });
        if (normalizeText(confirmName) !== workspace.name) return abort({ code: 'workspace.confirmMismatch' });
        for (const table of owned) await table.where('workspaceId').equals(id).delete();
        await db.workspaces.delete(id);
      }),
    );
  }

  async function setWorkspaceArchived(id: WorkspaceId, archived: boolean): Promise<RepoResult<void>> {
    return run(() =>
      db.transaction('rw', db.workspaces, async () => {
        const updated = await db.workspaces.update(id, { archived: archived ? 1 : 0, updatedAt: now() });
        if (updated === 0) abort({ code: 'workspace.notFound' });
      }),
    );
  }

  /**
   * Applies one inventory operation. Fails with `revision.stale` if another
   * writer (for example, another tab) moved the workspace forward first.
   * On any failure nothing is written.
   */
  async function commitOperation(
    workspaceId: WorkspaceId,
    expectedRevisionId: RevisionId,
    operation: Operation,
  ): Promise<RepoResult<Revision>> {
    return run(() =>
      db.transaction('rw', db.workspaces, db.revisions, async () => {
        const workspace = await db.workspaces.get(workspaceId);
        if (!workspace) return abort({ code: 'workspace.notFound' });
        if (workspace.archived) return abort({ code: 'workspace.archived' });
        if (workspace.currentRevisionId !== expectedRevisionId) return abort({ code: 'revision.stale' });
        const current = await db.revisions.get(expectedRevisionId);
        if (!current || current.workspaceId !== workspaceId) return abort({ code: 'storage.failed' });
        // Merges only happen through confirmMerge, which validates documents.
        if (operation.type === 'merge.applied') return abort({ code: 'operation.invalid' });

        const next = createNextRevision(current, operation, stamp());
        if (!next.ok) return abort(next.error);

        await db.revisions.add(next.value);
        deps.faults?.afterRevisionWrite?.();
        await db.workspaces.update(workspaceId, { currentRevisionId: next.value.id, updatedAt: next.value.createdAt });
        return next.value;
      }),
    );
  }

  async function listRevisions(workspaceId: WorkspaceId): Promise<Revision[]> {
    return db.revisions
      .where('[workspaceId+sequence]')
      .between([workspaceId, Dexie.minKey], [workspaceId, Dexie.maxKey])
      .toArray();
  }

  async function exportWorkspace(workspaceId: WorkspaceId): Promise<RepoResult<WorkspaceExport>> {
    return run(() =>
      db.transaction('r', [db.workspaces, db.revisions, db.checkouts, db.submissions, db.batches, db.resolutions], async () => {
        const workspace = await db.workspaces.get(workspaceId);
        if (!workspace) return abort({ code: 'workspace.notFound' });
        const revisions = await listRevisions(workspaceId);
        const documents = {
          checkouts: await db.checkouts.where('workspaceId').equals(workspaceId).toArray(),
          submissions: await db.submissions.where('workspaceId').equals(workspaceId).toArray(),
          batches: await db.batches.where('workspaceId').equals(workspaceId).toArray(),
          resolutions: await db.resolutions.where('workspaceId').equals(workspaceId).toArray(),
        };
        const exported = createExport({ id: workspace.id, name: workspace.name, createdAt: workspace.createdAt }, revisions, now(), documents);
        if (exported.currentRevisionId !== workspace.currentRevisionId) return abort({ code: 'storage.failed' });
        return exported;
      }),
    );
  }

  /**
   * Imports a validated export. Never replaces anything:
   * - mode 'original' keeps every ID and fails with `workspace.exists` if any is taken;
   * - mode 'copy' assigns new IDs to the workspace, revisions, operations,
   *   documents, branches, and batches, and records the source workspace.
   */
  async function importWorkspace(
    data: WorkspaceExport,
    mode: 'original' | 'copy',
    copyName?: string,
  ): Promise<RepoResult<WorkspaceRecord>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.revisions, db.checkouts, db.submissions, db.batches, db.resolutions], async () => {
        const source = mode === 'copy' ? remapExport(data, ids, checkName(copyName ?? data.workspace.name)) : data;
        if (await db.workspaces.get(source.workspace.id)) return abort({ code: 'workspace.exists' });
        const last = source.revisions[source.revisions.length - 1];
        if (!last) return abort({ code: 'import.shape' });
        const record: WorkspaceRecord = {
          id: source.workspace.id,
          name: checkName(source.workspace.name),
          createdAt: source.workspace.createdAt,
          updatedAt: now(),
          archived: 0,
          currentRevisionId: last.id,
          importedFrom: mode === 'copy' ? data.workspace.id : null,
        };
        // Revision, document, branch, and batch IDs are global keys. A collision
        // means this history (or part of it) is already here, so it is refused
        // like an existing workspace. bulkAdd would also fail and abort everything.
        const { checkouts, submissions, batches, resolutions } = source.documents;
        const taken = [
          ...(await db.revisions.bulkGet(source.revisions.map((r) => r.id))),
          ...(await db.checkouts.bulkGet(checkouts.map((c) => c.documentId))),
          ...(await db.batches.bulkGet(batches.map((b) => b.id))),
          ...(await Promise.all(checkouts.map((c) => db.checkouts.where('branchId').equals(c.branchId).first()))),
        ];
        if (taken.some(Boolean)) return abort({ code: 'workspace.exists' });
        await db.revisions.bulkAdd([...source.revisions]);
        await db.checkouts.bulkAdd([...checkouts]);
        await db.submissions.bulkAdd([...submissions]);
        await db.batches.bulkAdd([...batches]);
        await db.resolutions.bulkAdd([...resolutions]);
        await db.workspaces.add(record);
        return record;
      }),
    );
  }

  // ---------- physical documents (Phase 04) ----------

  const activeWorkspace = async (workspaceId: WorkspaceId): Promise<WorkspaceRecord> => {
    const workspace = await db.workspaces.get(workspaceId);
    if (!workspace) return abort({ code: 'workspace.notFound' });
    if (workspace.archived) return abort({ code: 'workspace.archived' });
    return workspace;
  };

  const draftBatch = async (workspaceId: WorkspaceId): Promise<ReviewBatch | undefined> =>
    (await db.batches.where('workspaceId').equals(workspaceId).toArray()).find((b) => b.status === 'draft');

  /** Adds submitted documents to the workspace's single draft batch, creating it if needed. Runs inside a transaction. */
  async function addToDraft(workspaceId: WorkspaceId, documentIds: readonly DocumentId[]): Promise<ReviewBatch> {
    for (const documentId of documentIds) {
      const checkout = await db.checkouts.get(documentId);
      if (!checkout) return abort({ code: 'document.unknown' });
      if (checkout.workspaceId !== workspaceId) return abort({ code: 'document.crossWorkspace' });
      if (checkout.status !== 'submitted') return abort({ code: 'document.notPending' });
    }
    const at = now();
    const existing = await draftBatch(workspaceId);
    const batch: ReviewBatch = existing
      ? { ...existing, documentIds: [...new Set([...existing.documentIds, ...documentIds])].sort(), updatedAt: at }
      : { id: ids.batch(), workspaceId, status: 'draft', documentIds: [...new Set(documentIds)].sort(), createdAt: at, updatedAt: at, revisionId: null };
    await db.batches.put(batch);
    return batch;
  }

  /** Issues a new document from a revision of the workspace (by default its current revision). */
  async function createDocumentCheckout(input: {
    workspaceId: WorkspaceId;
    baseRevisionId: RevisionId;
    itemIds: readonly ItemId[];
    locale: DocumentLocale;
  }): Promise<RepoResult<DocumentCheckout>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.revisions, db.checkouts], async () => {
        const workspace = await activeWorkspace(input.workspaceId);
        const current = await db.revisions.get(workspace.currentRevisionId);
        const base = await db.revisions.get(input.baseRevisionId);
        if (!current) return abort({ code: 'storage.failed' });
        if (!base) return abort({ code: 'base.missing' });
        const created = createCheckout(
          { workspaceId: input.workspaceId, base, currentSequence: current.sequence, itemIds: input.itemIds, locale: input.locale },
          { documentId: ids.document(), branchId: ids.branch(), createdAt: now() },
        );
        if (!created.ok) return abort(created.error);
        await db.checkouts.add(created.value);
        return created.value;
      }),
    );
  }

  /** Marks an open document as cancelled (for example, the paper was lost). Final. */
  async function cancelDocument(documentId: DocumentId): Promise<RepoResult<void>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.checkouts], async () => {
        const checkout = await db.checkouts.get(documentId);
        if (!checkout) return abort({ code: 'document.unknown' });
        await activeWorkspace(checkout.workspaceId);
        if (checkout.status !== 'open') return abort({ code: 'document.notOpen' });
        await db.checkouts.update(documentId, { status: 'cancelled', updatedAt: now() });
      }),
    );
  }

  /**
   * Records a transcribed document. Idempotent: an identical payload returns
   * `duplicate` and writes nothing, whatever the document's status. A
   * different payload for a document that already has one is refused.
   */
  async function submitDocument(
    workspaceId: WorkspaceId,
    input: unknown,
    options: { addToBatch: boolean },
  ): Promise<RepoResult<ReceiveResult>> {
    const documentId = (input as { documentId?: unknown } | null)?.documentId;
    if (!isDocumentId(documentId)) return { ok: false, error: { code: 'submission.shape' } };
    return run(() =>
      db.transaction('rw', [db.workspaces, db.checkouts, db.submissions, db.batches], async () => {
        const checkout = await db.checkouts.get(documentId);
        if (!checkout) return abort({ code: 'document.unknown' });
        if (checkout.workspaceId !== workspaceId) return abort({ code: 'document.crossWorkspace' });
        const existing = (await db.submissions.get(documentId)) ?? null;
        const received = receiveSubmission(checkout, existing, input, now());
        if (!received.ok) return abort(received.error);
        if (received.value.status === 'duplicate') return received.value;
        await activeWorkspace(workspaceId);
        await db.submissions.add(received.value.submission);
        await db.checkouts.update(documentId, { status: 'submitted', updatedAt: received.value.submission.receivedAt });
        if (options.addToBatch) await addToDraft(workspaceId, [documentId]);
        return received.value;
      }),
    );
  }

  async function addToBatch(workspaceId: WorkspaceId, documentIds: readonly DocumentId[]): Promise<RepoResult<ReviewBatch>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.checkouts, db.batches], async () => {
        await activeWorkspace(workspaceId);
        return addToDraft(workspaceId, documentIds);
      }),
    );
  }

  const editableBatch = async (batchId: BatchId): Promise<ReviewBatch> => {
    const batch = await db.batches.get(batchId);
    if (!batch) return abort({ code: 'batch.notFound' });
    if (batch.status !== 'draft') return abort({ code: 'batch.notDraft' });
    await activeWorkspace(batch.workspaceId);
    return batch;
  };

  /** Takes a document out of the draft batch; it stays submitted and pending. */
  async function removeFromBatch(batchId: BatchId, documentId: DocumentId): Promise<RepoResult<void>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.batches, db.resolutions], async () => {
        const batch = await editableBatch(batchId);
        const documentIds = batch.documentIds.filter((id) => id !== documentId);
        await db.batches.update(batchId, documentIds.length > 0 ? { documentIds, updatedAt: now() } : { documentIds, status: 'discarded', updatedAt: now() });
        // Drop the decisions that belonged to the removed document.
        const resolution = await db.resolutions.get(batchId);
        if (resolution) {
          const decisions = Object.fromEntries(Object.entries(resolution.decisions).filter(([key, d]) => !key.startsWith(`${documentId}#`) && !(d.action === 'choose' && d.source === documentId)));
          await db.resolutions.update(batchId, { decisions, updatedAt: now() });
        }
      }),
    );
  }

  /** Stores draft decisions, apart from the submissions, so a reload keeps them. */
  async function saveDecisions(batchId: BatchId, decisions: Decisions): Promise<RepoResult<void>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.batches, db.resolutions], async () => {
        const batch = await editableBatch(batchId);
        const resolution: MergeResolution = { batchId, workspaceId: batch.workspaceId, decisions, updatedAt: now(), confirmedAt: null, revisionId: null };
        await db.resolutions.put(resolution);
      }),
    );
  }

  /** Abandons a draft batch. Its documents stay submitted and can be reviewed later. */
  async function discardBatch(batchId: BatchId): Promise<RepoResult<void>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.batches], async () => {
        await editableBatch(batchId);
        await db.batches.update(batchId, { status: 'discarded', updatedAt: now() });
      }),
    );
  }

  /**
   * Confirms a batch. In ONE transaction: rechecks that the workspace is
   * active and still at the revision the operator reviewed, that the batch is
   * a draft, and that every document is still pending; recomputes the plan
   * from stored data and the given decisions; and only if it is ready writes
   * the merge revision, the pointer, the resolution, the batch, and every
   * document status. Any failure writes nothing.
   */
  async function confirmMerge(batchId: BatchId, expectedRevisionId: RevisionId, decisions: Decisions): Promise<RepoResult<Revision>> {
    return run(() =>
      db.transaction('rw', [db.workspaces, db.revisions, db.checkouts, db.submissions, db.batches, db.resolutions], async () => {
        const batch = await editableBatch(batchId);
        const workspace = await activeWorkspace(batch.workspaceId);
        if (workspace.currentRevisionId !== expectedRevisionId) return abort({ code: 'merge.stale' });
        const current = await db.revisions.get(workspace.currentRevisionId);
        if (!current) return abort({ code: 'storage.failed' });
        const entries: MergeEntry[] = [];
        for (const documentId of batch.documentIds) {
          const checkout = await db.checkouts.get(documentId);
          const submission = await db.submissions.get(documentId);
          if (!checkout || !submission) return abort({ code: 'document.unknown' });
          const base = await db.revisions.get(checkout.baseRevisionId);
          if (!base || base.workspaceId !== workspace.id) return abort({ code: 'base.missing' });
          entries.push({ checkout, submission });
        }
        const planned = planMerge({ workspaceId: workspace.id, workspaceArchived: false, current, entries, decisions });
        if (!planned.ok) return abort(planned.error);
        const operation = buildMergeOperation(planned.value, batch.id);
        if (!operation.ok) {
          return abort({ code: 'merge.notReady', details: { unresolved: planned.value.unresolved.length, issues: planned.value.issues.length } });
        }
        const next = createNextRevision(current, operation.value, stamp());
        if (!next.ok) return abort(next.error);
        const at = next.value.createdAt;
        await db.revisions.add(next.value);
        deps.faults?.afterRevisionWrite?.();
        await db.workspaces.update(workspace.id, { currentRevisionId: next.value.id, updatedAt: at });
        for (const source of operation.value.sources) {
          await db.checkouts.update(source.documentId, { status: documentOutcome(source), mergedRevisionId: next.value.id, updatedAt: at });
        }
        await db.batches.update(batch.id, { status: 'merged', revisionId: next.value.id, updatedAt: at });
        await db.resolutions.put({ batchId: batch.id, workspaceId: workspace.id, decisions, updatedAt: at, confirmedAt: at, revisionId: next.value.id });
        return next.value;
      }),
    );
  }

  return {
    createWorkspace,
    renameWorkspace,
    setWorkspaceArchived,
    deleteWorkspace,
    commitOperation,
    listRevisions,
    exportWorkspace,
    importWorkspace,
    createDocumentCheckout,
    cancelDocument,
    submitDocument,
    addToBatch,
    removeFromBatch,
    saveDecisions,
    discardBatch,
    confirmMerge,
  };
}

export type Repository = ReturnType<typeof createRepository>;
