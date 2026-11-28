// Reactive reads. useLiveQuery re-runs when the underlying tables change,
// including changes made in other tabs of the same browser.

import { useLiveQuery } from 'dexie-react-hooks';
import type { Revision, RevisionId, WorkspaceId } from '@paperloop/core';
import { db, repository } from './client.ts';
import type { WorkspaceRecord } from './db.ts';

export function useWorkspaces(): WorkspaceRecord[] | undefined {
  return useLiveQuery(() => db.workspaces.orderBy('updatedAt').reverse().toArray(), []);
}

export interface WorkspaceListEntry {
  readonly workspace: WorkspaceRecord;
  readonly sequence: number;
  readonly items: number;
}

/** Workspaces with their current revision number and item count, newest first. */
export function useWorkspaceList(): WorkspaceListEntry[] | undefined {
  return useLiveQuery(async () => {
    const workspaces = await db.workspaces.orderBy('updatedAt').reverse().toArray();
    const currents = await db.revisions.bulkGet(workspaces.map((w) => w.currentRevisionId));
    return workspaces.map((workspace, i) => {
      const current = currents[i];
      return {
        workspace,
        sequence: current?.sequence ?? 0,
        items: current ? Object.values(current.state.items).filter((item) => !item.archived).length : 0,
      };
    });
  }, []);
}

export interface WorkspaceView {
  readonly workspace: WorkspaceRecord;
  readonly current: Revision;
}

/** undefined while loading, null when the workspace (or its revision) does not exist. */
export function useWorkspace(id: string | undefined): WorkspaceView | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const workspace = await db.workspaces.get(id as WorkspaceId);
    if (!workspace) return null;
    const current = await db.revisions.get(workspace.currentRevisionId);
    return current ? { workspace, current } : null;
  }, [id]);
}

export function useRevisions(id: WorkspaceId | undefined): Revision[] | undefined {
  return useLiveQuery(async () => (id ? repository.listRevisions(id) : []), [id]);
}

export function useRevision(id: string | undefined): Revision | null | undefined {
  return useLiveQuery(async () => (id ? ((await db.revisions.get(id as RevisionId)) ?? null) : null), [id]);
}
