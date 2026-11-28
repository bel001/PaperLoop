import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie';
import type {
  BatchId,
  DocumentCheckout,
  DocumentId,
  DocumentSubmission,
  MergeResolution,
  Revision,
  RevisionId,
  ReviewBatch,
  WorkspaceId,
} from '@paperloop/core';

/** Workspace metadata. The inventory itself is the snapshot of `currentRevisionId`. */
export interface WorkspaceRecord {
  readonly id: WorkspaceId;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  /** 0 or 1: IndexedDB cannot index booleans. */
  readonly archived: 0 | 1;
  readonly currentRevisionId: RevisionId;
  /** Source workspace ID when imported as a copy. */
  readonly importedFrom: WorkspaceId | null;
}

export type PaperLoopDb = Dexie & {
  workspaces: EntityTable<WorkspaceRecord, 'id'>;
  revisions: EntityTable<Revision, 'id'>;
  checkouts: EntityTable<DocumentCheckout, 'documentId'>;
  submissions: EntityTable<DocumentSubmission, 'documentId'>;
  batches: EntityTable<ReviewBatch, 'id'>;
  resolutions: EntityTable<MergeResolution, 'batchId'>;
};

export type { BatchId, DocumentId };

export const DB_NAME = 'paperloop';

/** Schema history. Never edit a released version: add a new one. */
export const SCHEMA_V1 = {
  workspaces: 'id, archived, updatedAt',
  // The unique compound index is a second guard against two writers
  // creating the same sequence number in one workspace.
  revisions: 'id, workspaceId, &[workspaceId+sequence]',
} as const;

/**
 * Version 2 (Phase 04) only adds tables, so no existing record is rewritten.
 * Every new table is owned by a workspace through its `workspaceId` index.
 */
export const SCHEMA_V2 = {
  ...SCHEMA_V1,
  checkouts: 'documentId, workspaceId, &branchId',
  submissions: 'documentId, workspaceId',
  batches: 'id, workspaceId',
  resolutions: 'batchId, workspaceId',
} as const;

export const SCHEMA_VERSION = 2;

/**
 * Tables whose records belong to one workspace: every table except
 * `workspaces`, found through their `workspaceId` index. Permanent deletion
 * clears all of them, including tables added by later schema versions.
 */
export function workspaceOwnedTables(db: Dexie): Table[] {
  return db.tables.filter((table) => table.name !== 'workspaces' && table.schema.idxByName['workspaceId'] !== undefined);
}

export interface OpenOptions {
  /** Test-only: runs inside the version 2 upgrade transaction (for example, to make it fail). */
  readonly onUpgradeToV2?: (tx: Transaction) => void | Promise<void>;
}

/**
 * Opens (or creates and upgrades) the PaperLoop database. Tests pass a unique
 * name. If an upgrade fails, IndexedDB aborts the version change and the
 * database stays at its previous version with its data intact; the app shows
 * an error and never deletes or resets the database.
 */
export function openDatabase(name: string = DB_NAME, options: OpenOptions = {}): PaperLoopDb {
  const db = new Dexie(name) as PaperLoopDb;
  db.version(1).stores(SCHEMA_V1);
  const v2 = db.version(2).stores(SCHEMA_V2);
  if (options.onUpgradeToV2) v2.upgrade(guardUpgrade(options.onUpgradeToV2));
  return db;
}

/**
 * Wraps an upgrade function so any failure surfaces as `UpgradeError`
 * (mapped to `storage.upgradeFailed`). Future data-rewriting upgrades must
 * use it too. IndexedDB rolls the whole version change back on failure.
 */
export function guardUpgrade(fn: (tx: Transaction) => void | Promise<void>) {
  return async (tx: Transaction) => {
    try {
      await fn(tx);
    } catch (cause) {
      const error = new Error(`PaperLoop database upgrade failed: ${cause instanceof Error ? cause.message : String(cause)}`);
      error.name = 'UpgradeError';
      throw error;
    }
  };
}
