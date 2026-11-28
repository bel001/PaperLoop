// Versioned JSON export and strict, replay-verified import.

import { deepEqual } from './canonical.ts';
import {
  isItemId,
  isOperationId,
  isRevisionId,
  isWorkspaceId,
  type IdGenerator,
  type RevisionId,
  type WorkspaceId,
} from './ids.ts';
import { applyOperation, EMPTY_STATE, LIMITS, type InventoryState, type Item, type Operation } from './inventory.ts';
import { err, ok, type Result } from './result.ts';
import type { Revision } from './revision.ts';
import { isUnitCode } from './units.ts';

export const EXPORT_FORMAT = 'paperloop.workspace';
export const EXPORT_VERSION = 1;

export interface WorkspaceMeta {
  readonly id: WorkspaceId;
  readonly name: string;
  readonly createdAt: string;
}

export interface WorkspaceExport {
  readonly format: typeof EXPORT_FORMAT;
  readonly version: typeof EXPORT_VERSION;
  readonly exportedAt: string;
  readonly workspace: WorkspaceMeta;
  readonly currentRevisionId: RevisionId;
  /** Ordered by sequence, starting at 0. */
  readonly revisions: readonly Revision[];
}

export type ImportErrorCode =
  | 'import.notJson'
  | 'import.format'
  | 'import.version'
  | 'import.shape'
  | 'import.chain'
  | 'import.replay'
  | 'import.currentRevision';

export interface ImportError {
  readonly code: ImportErrorCode;
  /** Index of the first revision that failed, when relevant. */
  readonly at?: number;
}

export function createExport(workspace: WorkspaceMeta, revisions: readonly Revision[], exportedAt: string): WorkspaceExport {
  const ordered = [...revisions].sort((a, b) => a.sequence - b.sequence);
  const last = ordered[ordered.length - 1];
  if (!last) throw new Error('A workspace always has at least its initial revision.');
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt, workspace, currentRevisionId: last.id, revisions: ordered };
}

// ---------- shape validation (untrusted input) ----------

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 10_000): v is string => typeof v === 'string' && v.length <= max;
const isIso = (v: unknown): v is string => isStr(v, 40) && !Number.isNaN(Date.parse(v));
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hasOnly = (v: Rec, keys: readonly string[]) => Object.keys(v).every((k) => keys.includes(k));

function isOperationShape(v: unknown): v is Operation {
  if (!isRec(v) || typeof v['type'] !== 'string') return false;
  switch (v['type']) {
    case 'workspace.initialized':
      return hasOnly(v, ['type']);
    case 'item.created': {
      const item = v['item'];
      return (
        hasOnly(v, ['type', 'item', 'initialQuantity']) &&
        isNum(v['initialQuantity']) &&
        isRec(item) &&
        hasOnly(item, ['id', 'name', 'sku', 'unit', 'minimum']) &&
        isItemId(item['id']) &&
        isStr(item['name'], LIMITS.name * 4) &&
        isStr(item['sku'], LIMITS.sku * 4) &&
        isUnitCode(item['unit']) &&
        isNum(item['minimum'])
      );
    }
    case 'item.updated': {
      const c = v['changes'];
      return (
        hasOnly(v, ['type', 'itemId', 'changes']) &&
        isItemId(v['itemId']) &&
        isRec(c) &&
        hasOnly(c, ['name', 'sku', 'unit', 'minimum']) &&
        (c['name'] === undefined || isStr(c['name'], LIMITS.name * 4)) &&
        (c['sku'] === undefined || isStr(c['sku'], LIMITS.sku * 4)) &&
        (c['unit'] === undefined || isUnitCode(c['unit'])) &&
        (c['minimum'] === undefined || isNum(c['minimum']))
      );
    }
    case 'stock.adjusted':
      return (
        hasOnly(v, ['type', 'itemId', 'direction', 'amount', 'reason', 'note']) &&
        isItemId(v['itemId']) &&
        (v['direction'] === 'add' || v['direction'] === 'remove') &&
        isNum(v['amount']) &&
        isStr(v['reason'], 40) &&
        isStr(v['note'], LIMITS.note * 4)
      );
    case 'item.archived':
    case 'item.restored':
      return hasOnly(v, ['type', 'itemId']) && isItemId(v['itemId']);
    default:
      return false;
  }
}

function isItemShape(key: string, v: unknown): v is Item {
  return (
    isRec(v) &&
    hasOnly(v, ['id', 'name', 'sku', 'unit', 'quantity', 'minimum', 'archived']) &&
    v['id'] === key &&
    isItemId(v['id']) &&
    isStr(v['name'], LIMITS.name * 4) &&
    isStr(v['sku'], LIMITS.sku * 4) &&
    isUnitCode(v['unit']) &&
    isNum(v['quantity']) &&
    isNum(v['minimum']) &&
    typeof v['archived'] === 'boolean'
  );
}

function isStateShape(v: unknown): v is InventoryState {
  if (!isRec(v) || !hasOnly(v, ['items']) || !isRec(v['items'])) return false;
  return Object.entries(v['items']).every(([key, item]) => isItemShape(key, item));
}

function isRevisionShape(v: unknown): v is Revision {
  return (
    isRec(v) &&
    hasOnly(v, ['id', 'workspaceId', 'parentId', 'sequence', 'createdAt', 'operationId', 'operation', 'state']) &&
    isRevisionId(v['id']) &&
    isWorkspaceId(v['workspaceId']) &&
    (v['parentId'] === null || isRevisionId(v['parentId'])) &&
    Number.isSafeInteger(v['sequence']) &&
    isIso(v['createdAt']) &&
    isOperationId(v['operationId']) &&
    isOperationShape(v['operation']) &&
    isStateShape(v['state'])
  );
}

/**
 * Validates an untrusted export: structure, a linear revision chain, unique
 * IDs, and a replay of every operation that must reproduce every stored
 * snapshot exactly. Nothing is written; the caller decides how to import.
 */
export function parseWorkspaceExport(input: unknown): Result<WorkspaceExport, ImportError> {
  if (!isRec(input) || input['format'] !== EXPORT_FORMAT) return err({ code: 'import.format' });
  if (input['version'] !== EXPORT_VERSION) return err({ code: 'import.version' });
  const ws = input['workspace'];
  const revisions = input['revisions'];
  if (
    !hasOnly(input, ['format', 'version', 'exportedAt', 'workspace', 'currentRevisionId', 'revisions']) ||
    !isIso(input['exportedAt']) ||
    !isRec(ws) ||
    !hasOnly(ws, ['id', 'name', 'createdAt']) ||
    !isWorkspaceId(ws['id']) ||
    !isStr(ws['name'], 200) ||
    ws['name'].trim().length === 0 ||
    !isIso(ws['createdAt']) ||
    !isRevisionId(input['currentRevisionId']) ||
    !Array.isArray(revisions) ||
    revisions.length === 0 ||
    revisions.length > 100_000
  ) {
    return err({ code: 'import.shape' });
  }

  const seenRevisions = new Set<string>();
  const seenOperations = new Set<string>();
  let previous: Revision | null = null;
  for (let index = 0; index < revisions.length; index++) {
    const rev: unknown = revisions[index];
    if (!isRevisionShape(rev)) return err({ code: 'import.shape', at: index });
    const chained =
      rev.workspaceId === ws['id'] &&
      rev.sequence === index &&
      !seenRevisions.has(rev.id) &&
      !seenOperations.has(rev.operationId) &&
      (previous === null ? rev.parentId === null : rev.parentId === previous.id);
    if (!chained) return err({ code: 'import.chain', at: index });
    seenRevisions.add(rev.id);
    seenOperations.add(rev.operationId);

    if (previous === null) {
      if (rev.operation.type !== 'workspace.initialized' || !deepEqual(rev.state, EMPTY_STATE)) {
        return err({ code: 'import.replay', at: index });
      }
    } else {
      if (rev.operation.type === 'workspace.initialized') return err({ code: 'import.replay', at: index });
      const replayed = applyOperation(previous.state, rev.operation);
      if (!replayed.ok || !deepEqual(replayed.value, rev.state)) return err({ code: 'import.replay', at: index });
    }
    previous = rev;
  }
  if (!previous || input['currentRevisionId'] !== previous.id) return err({ code: 'import.currentRevision' });

  return ok(input as unknown as WorkspaceExport);
}

/**
 * Re-identifies an export so it can be imported next to the original without
 * replacing it: a new workspace ID and new revision and operation IDs. Item IDs
 * are scoped to a workspace and stay unchanged; states and operations are kept.
 */
export function remapExport(source: WorkspaceExport, ids: IdGenerator, name: string): WorkspaceExport {
  const workspaceId = ids.workspace();
  const revisionMap = new Map<RevisionId, RevisionId>();
  const revisions = source.revisions.map((rev) => {
    const id = ids.revision();
    revisionMap.set(rev.id, id);
    return {
      ...rev,
      id,
      workspaceId,
      parentId: rev.parentId === null ? null : (revisionMap.get(rev.parentId) ?? null),
      operationId: ids.operation(),
    };
  });
  const current = revisionMap.get(source.currentRevisionId);
  if (!current) throw new Error('Validated exports always contain their current revision.');
  return { ...source, workspace: { ...source.workspace, id: workspaceId, name }, currentRevisionId: current, revisions };
}
