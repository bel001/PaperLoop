import Dexie, { type EntityTable, type Table } from 'dexie';
import type { Revision, RevisionId, WorkspaceId } from '@paperloop/core';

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
};

export const DB_NAME = 'paperloop';

/**
 * Tables whose records belong to one workspace: every table except
 * `workspaces`, found through their `workspaceId` index. Permanent deletion
 * clears all of them, including tables added by later schema versions.
 */
export function workspaceOwnedTables(db: Dexie): Table[] {
  return db.tables.filter((table) => table.name !== 'workspaces' && table.schema.idxByName['workspaceId'] !== undefined);
}

/** Opens (or creates) the PaperLoop database. Tests pass a unique name. */
export function openDatabase(name: string = DB_NAME): PaperLoopDb {
  const db = new Dexie(name) as PaperLoopDb;
  db.version(1).stores({
    workspaces: 'id, archived, updatedAt',
    // The unique compound index is a second guard against two writers
    // creating the same sequence number in one workspace.
    revisions: 'id, workspaceId, &[workspaceId+sequence]',
  });
  return db;
}
