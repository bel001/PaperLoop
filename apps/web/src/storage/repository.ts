// All writes go through this module. Every inventory change writes the new
// revision and moves the workspace pointer in ONE IndexedDB transaction, after
// checking that the caller's expected revision is still the current one.

import Dexie from 'dexie';
import {
  createExport,
  createInitialRevision,
  createNextRevision,
  normalizeText,
  remapExport,
  type IdGenerator,
  type Operation,
  type Revision,
  type RevisionId,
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
      db.transaction('r', db.workspaces, db.revisions, async () => {
        const workspace = await db.workspaces.get(workspaceId);
        if (!workspace) return abort({ code: 'workspace.notFound' });
        const revisions = await listRevisions(workspaceId);
        const exported = createExport({ id: workspace.id, name: workspace.name, createdAt: workspace.createdAt }, revisions, now());
        if (exported.currentRevisionId !== workspace.currentRevisionId) return abort({ code: 'storage.failed' });
        return exported;
      }),
    );
  }

  /**
   * Imports a validated export. Never replaces anything:
   * - mode 'original' keeps the IDs and fails with `workspace.exists` if the ID is taken;
   * - mode 'copy' assigns new workspace and revision IDs and records the source.
   */
  async function importWorkspace(
    data: WorkspaceExport,
    mode: 'original' | 'copy',
    copyName?: string,
  ): Promise<RepoResult<WorkspaceRecord>> {
    return run(() =>
      db.transaction('rw', db.workspaces, db.revisions, async () => {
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
        // Revision IDs are global keys. A collision means this history (or part
        // of it) is already here, so it is refused like an existing workspace.
        // bulkAdd would also fail on a collision and abort everything.
        const existing = await db.revisions.bulkGet(source.revisions.map((revision) => revision.id));
        if (existing.some(Boolean)) return abort({ code: 'workspace.exists' });
        await db.revisions.bulkAdd([...source.revisions]);
        await db.workspaces.add(record);
        return record;
      }),
    );
  }

  return { createWorkspace, renameWorkspace, setWorkspaceArchived, deleteWorkspace, commitOperation, listRevisions, exportWorkspace, importWorkspace };
}

export type Repository = ReturnType<typeof createRepository>;
