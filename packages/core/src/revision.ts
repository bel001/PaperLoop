import type { OperationId, RevisionId, WorkspaceId } from './ids.ts';
import { applyOperation, EMPTY_STATE, type DomainError, type InventoryState, type Operation } from './inventory.ts';
import { ok, type Result } from './result.ts';

/**
 * An immutable point in a workspace's history. It stores both the operation
 * (so the chain can be replayed and verified) and the resulting snapshot (so
 * any revision can be inspected, and later printed, on its own).
 */
export interface Revision {
  readonly id: RevisionId;
  readonly workspaceId: WorkspaceId;
  readonly parentId: RevisionId | null;
  readonly sequence: number;
  /** ISO 8601 UTC timestamp. */
  readonly createdAt: string;
  readonly operationId: OperationId;
  readonly operation: Operation;
  readonly state: InventoryState;
}

export interface RevisionStamp {
  readonly revisionId: RevisionId;
  readonly operationId: OperationId;
  readonly createdAt: string;
}

export function createInitialRevision(workspaceId: WorkspaceId, stamp: RevisionStamp): Revision {
  return {
    id: stamp.revisionId,
    workspaceId,
    parentId: null,
    sequence: 0,
    createdAt: stamp.createdAt,
    operationId: stamp.operationId,
    operation: { type: 'workspace.initialized' },
    state: EMPTY_STATE,
  };
}

/** Applies an operation on top of a parent revision. The parent is not modified. */
export function createNextRevision(parent: Revision, operation: Operation, stamp: RevisionStamp): Result<Revision, DomainError> {
  if (operation.type === 'workspace.initialized') {
    return { ok: false, error: { code: 'operation.invalid' } };
  }
  const applied = applyOperation(parent.state, operation);
  if (!applied.ok) return applied;
  return ok({
    id: stamp.revisionId,
    workspaceId: parent.workspaceId,
    parentId: parent.id,
    sequence: parent.sequence + 1,
    createdAt: stamp.createdAt,
    operationId: stamp.operationId,
    operation,
    state: applied.value,
  });
}
