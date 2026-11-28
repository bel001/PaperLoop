// Versioned JSON export and strict, replay-verified import.
// Version 2 adds physical documents (checkouts, submissions, review batches,
// resolutions). Version 1 files (Phase 03) are still accepted.

import { deepEqual } from './canonical.ts';
import {
  fingerprintOf,
  isSubmissionIntact,
  linesMatchBase,
  DOCUMENT_LOCALES,
  DOCUMENT_STATUSES,
  type DocumentCheckout,
  type DocumentSubmission,
  type ReviewBatch,
} from './documents.ts';
import {
  isBatchId,
  isBranchId,
  isDocumentId,
  isItemId,
  isOperationId,
  isRevisionId,
  isWorkspaceId,
  type BatchId,
  type BranchId,
  type DocumentId,
  type IdGenerator,
  type RevisionId,
  type WorkspaceId,
} from './ids.ts';
import { applyOperation, EMPTY_STATE, LIMITS, type InventoryState, type Item, type Operation } from './inventory.ts';
import { changeKey, documentOutcome, type Decision, type Decisions, type MergeResolution } from './merge.ts';
import { isDocumentChangeShape, isMergeOperationShape, isScanEvidenceShape, REASON_MAX, type MergeAppliedOperation, type MergeSource } from './provenance.ts';
import { err, ok, type Result } from './result.ts';
import type { Revision } from './revision.ts';
import { isUnitCode } from './units.ts';

export const EXPORT_FORMAT = 'paperloop.workspace';
export const EXPORT_VERSION = 2;
export const SUPPORTED_EXPORT_VERSIONS = [1, 2] as const;

export interface WorkspaceMeta {
  readonly id: WorkspaceId;
  readonly name: string;
  readonly createdAt: string;
}

export interface WorkspaceDocuments {
  readonly checkouts: readonly DocumentCheckout[];
  readonly submissions: readonly DocumentSubmission[];
  readonly batches: readonly ReviewBatch[];
  readonly resolutions: readonly MergeResolution[];
}

export const EMPTY_DOCUMENTS: WorkspaceDocuments = Object.freeze({ checkouts: [], submissions: [], batches: [], resolutions: [] });

export interface WorkspaceExport {
  readonly format: typeof EXPORT_FORMAT;
  readonly version: typeof EXPORT_VERSION;
  readonly exportedAt: string;
  readonly workspace: WorkspaceMeta;
  readonly currentRevisionId: RevisionId;
  /** Ordered by sequence, starting at 0. */
  readonly revisions: readonly Revision[];
  readonly documents: WorkspaceDocuments;
}

export type ImportErrorCode =
  | 'import.notJson'
  | 'import.format'
  | 'import.version'
  | 'import.shape'
  | 'import.chain'
  | 'import.replay'
  | 'import.currentRevision'
  | 'import.documents';

export interface ImportError {
  readonly code: ImportErrorCode;
  /** Index of the first revision that failed, when relevant. */
  readonly at?: number;
  /** Which document rule failed, for import.documents. */
  readonly rule?: string;
}

const byId = <T>(key: (x: T) => string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);

export function createExport(
  workspace: WorkspaceMeta,
  revisions: readonly Revision[],
  exportedAt: string,
  documents: WorkspaceDocuments = EMPTY_DOCUMENTS,
): WorkspaceExport {
  const ordered = [...revisions].sort((a, b) => a.sequence - b.sequence);
  const last = ordered[ordered.length - 1];
  if (!last) throw new Error('A workspace always has at least its initial revision.');
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt,
    workspace,
    currentRevisionId: last.id,
    revisions: ordered,
    documents: {
      checkouts: [...documents.checkouts].sort(byId((c) => c.documentId)),
      submissions: [...documents.submissions].sort(byId((s) => s.documentId)),
      batches: [...documents.batches].sort(byId((b) => b.id)),
      resolutions: [...documents.resolutions].sort(byId((r) => r.batchId)),
    },
  };
}

// ---------- shape validation (untrusted input) ----------

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 10_000): v is string => typeof v === 'string' && v.length <= max;
const isIso = (v: unknown): v is string => isStr(v, 40) && !Number.isNaN(Date.parse(v));
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const hasOnly = (v: Rec, keys: readonly string[]) => Object.keys(v).every((k) => keys.includes(k));
const hasExactly = (v: Rec, keys: readonly string[]) => hasOnly(v, keys) && keys.every((k) => k in v);
const isArr = (v: unknown, max: number): v is unknown[] => Array.isArray(v) && v.length <= max;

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
    case 'merge.applied':
      return isMergeOperationShape(v);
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

function isLineShape(v: unknown): boolean {
  return (
    isRec(v) &&
    hasExactly(v, ['itemId', 'name', 'sku', 'unit', 'quantity', 'minimum']) &&
    isItemId(v['itemId']) &&
    isStr(v['name'], LIMITS.name * 4) &&
    isStr(v['sku'], LIMITS.sku * 4) &&
    isUnitCode(v['unit']) &&
    isNum(v['quantity']) &&
    isNum(v['minimum'])
  );
}

function isCheckoutShape(v: unknown): v is DocumentCheckout {
  return (
    isRec(v) &&
    hasExactly(v, ['documentId', 'branchId', 'workspaceId', 'baseRevisionId', 'baseSequence', 'schemaVersion', 'locale', 'createdAt', 'updatedAt', 'status', 'lines', 'mergedRevisionId']) &&
    isDocumentId(v['documentId']) &&
    isBranchId(v['branchId']) &&
    isWorkspaceId(v['workspaceId']) &&
    isRevisionId(v['baseRevisionId']) &&
    Number.isSafeInteger(v['baseSequence']) &&
    v['schemaVersion'] === 1 &&
    (DOCUMENT_LOCALES as readonly unknown[]).includes(v['locale']) &&
    isIso(v['createdAt']) &&
    isIso(v['updatedAt']) &&
    (DOCUMENT_STATUSES as readonly unknown[]).includes(v['status']) &&
    isArr(v['lines'], 50) &&
    v['lines'].length > 0 &&
    v['lines'].every(isLineShape) &&
    (v['mergedRevisionId'] === null || isRevisionId(v['mergedRevisionId']))
  );
}

function isSubmissionShape(v: unknown): v is DocumentSubmission {
  return (
    isRec(v) &&
    hasExactly(v, ['documentId', 'branchId', 'workspaceId', 'baseRevisionId', 'schemaVersion', 'entryMethod', 'changes', 'note', 'fingerprint', 'receivedAt', ...('scan' in v ? ['scan'] : [])]) &&
    (v['entryMethod'] === 'scan' ? isScanEvidenceShape(v['scan']) : !('scan' in v)) &&
    isDocumentId(v['documentId']) &&
    isStr(v['fingerprint'], 64) &&
    isIso(v['receivedAt']) &&
    isArr(v['changes'], 200) &&
    v['changes'].every(isDocumentChangeShape)
  );
}

function isBatchShape(v: unknown): v is ReviewBatch {
  return (
    isRec(v) &&
    hasExactly(v, ['id', 'workspaceId', 'status', 'documentIds', 'createdAt', 'updatedAt', 'revisionId']) &&
    isBatchId(v['id']) &&
    isWorkspaceId(v['workspaceId']) &&
    (v['status'] === 'draft' || v['status'] === 'merged' || v['status'] === 'discarded') &&
    isArr(v['documentIds'], 500) &&
    v['documentIds'].every(isDocumentId) &&
    isIso(v['createdAt']) &&
    isIso(v['updatedAt']) &&
    (v['revisionId'] === null || isRevisionId(v['revisionId']))
  );
}

function isDecisionShape(v: unknown): v is Decision {
  if (!isRec(v)) return false;
  switch (v['action']) {
    case 'accept':
      return hasOnly(v, ['action']);
    case 'allocate':
      return hasOnly(v, ['action', 'amount', 'reason']) && isNum(v['amount']) && (v['reason'] === undefined || isStr(v['reason'], REASON_MAX));
    case 'reject':
      return hasOnly(v, ['action', 'reason']) && isStr(v['reason'], REASON_MAX);
    case 'choose':
      return hasOnly(v, ['action', 'source']) && (v['source'] === 'current' || isDocumentId(v['source']));
    default:
      return false;
  }
}

function isResolutionShape(v: unknown): v is MergeResolution {
  return (
    isRec(v) &&
    hasExactly(v, ['batchId', 'workspaceId', 'decisions', 'updatedAt', 'confirmedAt', 'revisionId']) &&
    isBatchId(v['batchId']) &&
    isWorkspaceId(v['workspaceId']) &&
    isRec(v['decisions']) &&
    Object.keys(v['decisions']).length <= 2000 &&
    Object.entries(v['decisions']).every(([k, d]) => k.length <= 200 && isDecisionShape(d)) &&
    isIso(v['updatedAt']) &&
    (v['confirmedAt'] === null || isIso(v['confirmedAt'])) &&
    (v['revisionId'] === null || isRevisionId(v['revisionId']))
  );
}

/**
 * Cross-checks documents against the validated revision history: identities,
 * base snapshots, fingerprints, statuses, and that every merge source refers
 * to exactly one merged document whose submission it repeats unchanged.
 */
function validateDocuments(workspaceId: WorkspaceId, revisions: readonly Revision[], documents: WorkspaceDocuments): Result<void, ImportError> {
  const bad = (rule: string) => err<ImportError>({ code: 'import.documents', rule });
  const revisionsById = new Map(revisions.map((r) => [r.id, r]));
  const checkouts = new Map<string, DocumentCheckout>();
  const branches = new Set<string>();
  for (const c of documents.checkouts) {
    if (checkouts.has(c.documentId) || branches.has(c.branchId)) return bad('checkout.unique');
    checkouts.set(c.documentId, c);
    branches.add(c.branchId);
    if (c.workspaceId !== workspaceId) return bad('checkout.workspace');
    const base = revisionsById.get(c.baseRevisionId);
    if (!base || !linesMatchBase(c, base)) return bad('checkout.base');
  }
  const submissions = new Map<string, DocumentSubmission>();
  for (const s of documents.submissions) {
    const c = checkouts.get(s.documentId);
    if (!c || submissions.has(s.documentId)) return bad('submission.reference');
    if (!isSubmissionIntact(c, s)) return bad('submission.intact');
    if (c.status === 'open' || c.status === 'cancelled') return bad('submission.status');
    submissions.set(s.documentId, s);
  }
  for (const c of checkouts.values()) {
    if (c.status !== 'open' && c.status !== 'cancelled' && !submissions.has(c.documentId)) return bad('checkout.submission');
  }

  const batches = new Map<string, ReviewBatch>();
  for (const b of documents.batches) {
    if (batches.has(b.id) || b.workspaceId !== workspaceId) return bad('batch.unique');
    if (new Set(b.documentIds).size !== b.documentIds.length || b.documentIds.some((d) => !checkouts.has(d))) return bad('batch.documents');
    batches.set(b.id, b);
  }
  if ([...batches.values()].filter((b) => b.status === 'draft').length > 1) return bad('batch.draft');

  // Every merge source must be a merged document, merged exactly once.
  const mergedBy = new Map<string, RevisionId>();
  const mergedBatches = new Set<string>();
  for (const rev of revisions) {
    if (rev.operation.type !== 'merge.applied') continue;
    const op: MergeAppliedOperation = rev.operation;
    const batch = batches.get(op.batchId);
    if (!batch || batch.status !== 'merged' || batch.revisionId !== rev.id || mergedBatches.has(op.batchId)) return bad('merge.batch');
    mergedBatches.add(op.batchId);
    if (!deepEqual([...batch.documentIds].sort(), op.sources.map((s) => s.documentId))) return bad('merge.batchDocuments');
    for (const source of op.sources) {
      const c = checkouts.get(source.documentId);
      const s = submissions.get(source.documentId);
      const base = revisionsById.get(source.baseRevisionId);
      if (!c || !s || mergedBy.has(source.documentId)) return bad('merge.source');
      if (!base || base.sequence >= rev.sequence) return bad('merge.base');
      if (
        c.branchId !== source.branchId ||
        c.baseRevisionId !== source.baseRevisionId ||
        s.fingerprint !== source.fingerprint ||
        s.note !== source.note ||
        s.entryMethod !== source.entryMethod ||
        !deepEqual(s.scan ?? null, source.scan ?? null) ||
        !deepEqual(s.changes, source.changes)
      ) {
        return bad('merge.provenance');
      }
      if (c.mergedRevisionId !== rev.id || c.status !== documentOutcome(source)) return bad('merge.status');
      mergedBy.set(source.documentId, rev.id);
    }
  }
  for (const c of checkouts.values()) {
    const final = c.status === 'merged' || c.status === 'rejected';
    if (final !== mergedBy.has(c.documentId) || (!final && c.mergedRevisionId !== null)) return bad('checkout.status');
  }
  for (const b of batches.values()) {
    if (b.status === 'merged' && !mergedBatches.has(b.id)) return bad('batch.merged');
    if (b.status !== 'merged' && b.revisionId !== null) return bad('batch.revision');
    if (b.status === 'draft' && b.documentIds.some((d) => checkouts.get(d)?.status !== 'submitted')) return bad('batch.pending');
  }
  const resolved = new Set<string>();
  for (const r of documents.resolutions) {
    const b = batches.get(r.batchId);
    if (!b || resolved.has(r.batchId) || r.workspaceId !== workspaceId) return bad('resolution.reference');
    resolved.add(r.batchId);
    const confirmed = r.confirmedAt !== null;
    if (confirmed !== (b.status === 'merged') || r.revisionId !== (confirmed ? b.revisionId : null)) return bad('resolution.status');
  }
  return ok(undefined);
}

/**
 * Validates an untrusted export: structure, a linear revision chain, unique
 * IDs, a replay of every operation that must reproduce every stored snapshot
 * exactly, and (version 2) the documents against that history. Nothing is
 * written; the caller decides how to import.
 */
export function parseWorkspaceExport(input: unknown): Result<WorkspaceExport, ImportError> {
  if (!isRec(input) || input['format'] !== EXPORT_FORMAT) return err({ code: 'import.format' });
  const version = input['version'];
  if (version !== 1 && version !== 2) return err({ code: 'import.version' });
  const ws = input['workspace'];
  const revisions = input['revisions'];
  const topKeys = ['format', 'version', 'exportedAt', 'workspace', 'currentRevisionId', 'revisions', ...(version === 2 ? ['documents'] : [])];
  if (
    !hasExactly(input, topKeys) ||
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
      // The stored snapshot is never trusted: it must equal the replayed state.
      const replayed = applyOperation(previous.state, rev.operation);
      if (!replayed.ok || !deepEqual(replayed.value, rev.state)) return err({ code: 'import.replay', at: index });
    }
    previous = rev;
  }
  if (!previous || input['currentRevisionId'] !== previous.id) return err({ code: 'import.currentRevision' });

  let documents: WorkspaceDocuments = EMPTY_DOCUMENTS;
  if (version === 2) {
    const d = input['documents'];
    if (
      !isRec(d) ||
      !hasExactly(d, ['checkouts', 'submissions', 'batches', 'resolutions']) ||
      !isArr(d['checkouts'], 10_000) ||
      !d['checkouts'].every(isCheckoutShape) ||
      !isArr(d['submissions'], 10_000) ||
      !d['submissions'].every(isSubmissionShape) ||
      !isArr(d['batches'], 10_000) ||
      !d['batches'].every(isBatchShape) ||
      !isArr(d['resolutions'], 10_000) ||
      !d['resolutions'].every(isResolutionShape)
    ) {
      return err({ code: 'import.shape' });
    }
    documents = d as unknown as WorkspaceDocuments;
  } else if (revisions.some((r: Revision) => r.operation.type === 'merge.applied')) {
    // Version 1 predates merges.
    return err({ code: 'import.version' });
  }
  const checked = validateDocuments(ws['id'], revisions as Revision[], documents);
  if (!checked.ok) return checked;
  return ok({ ...(input as unknown as Omit<WorkspaceExport, 'version' | 'documents'>), version: EXPORT_VERSION, documents });
}

/**
 * Re-identifies an export so it can be imported next to the original without
 * replacing it: new workspace, revision, operation, document, branch, and
 * batch IDs, rewritten everywhere they are referenced. Item IDs are scoped to
 * a workspace and stay unchanged. Fingerprints cover the document identity,
 * so they are recomputed; states and effects do not change.
 */
export function remapExport(source: WorkspaceExport, ids: IdGenerator, name: string): WorkspaceExport {
  const workspaceId = ids.workspace();
  const revisionMap = new Map<RevisionId, RevisionId>(source.revisions.map((r) => [r.id, ids.revision()]));
  const documentMap = new Map<DocumentId, DocumentId>(source.documents.checkouts.map((c) => [c.documentId, ids.document()]));
  const branchMap = new Map<BranchId, BranchId>(source.documents.checkouts.map((c) => [c.branchId, ids.branch()]));
  const batchMap = new Map<BatchId, BatchId>(source.documents.batches.map((b) => [b.id, ids.batch()]));
  const map = <K, V>(m: Map<K, V>, k: K): V => {
    const v = m.get(k);
    if (v === undefined) throw new Error('Validated exports reference only known IDs.');
    return v;
  };
  const rev = (id: RevisionId) => map(revisionMap, id);
  const revOrNull = (id: RevisionId | null) => (id === null ? null : rev(id));
  const doc = (id: DocumentId) => map(documentMap, id);

  const checkouts = source.documents.checkouts.map((c) => ({
    ...c,
    documentId: doc(c.documentId),
    branchId: map(branchMap, c.branchId),
    workspaceId,
    baseRevisionId: rev(c.baseRevisionId),
    mergedRevisionId: revOrNull(c.mergedRevisionId),
  }));
  const submissions = source.documents.submissions.map((s) => {
    const payload = {
      ...s,
      documentId: doc(s.documentId),
      branchId: map(branchMap, s.branchId),
      workspaceId,
      baseRevisionId: rev(s.baseRevisionId),
    };
    return { ...payload, fingerprint: fingerprintOf(payload) };
  });
  const fingerprintByDoc = new Map(submissions.map((s) => [s.documentId, s.fingerprint]));

  const revisions = source.revisions.map((r) => {
    let operation: Operation = r.operation;
    if (operation.type === 'merge.applied') {
      const sources: MergeSource[] = operation.sources
        .map((s) => {
          const documentId = doc(s.documentId);
          return {
            ...s,
            documentId,
            branchId: map(branchMap, s.branchId),
            baseRevisionId: rev(s.baseRevisionId),
            fingerprint: fingerprintByDoc.get(documentId) ?? s.fingerprint,
          };
        })
        .sort(byId((s) => s.documentId));
      operation = { ...operation, batchId: map(batchMap, operation.batchId), sources };
    }
    return {
      ...r,
      id: rev(r.id),
      workspaceId,
      parentId: revOrNull(r.parentId),
      operationId: ids.operation(),
      operation,
    };
  });

  const remapKey = (key: string): string => {
    const [documentId, index] = key.split('#');
    return index !== undefined && documentMap.has(documentId as DocumentId) ? changeKey(doc(documentId as DocumentId), Number(index)) : key;
  };
  const resolutions = source.documents.resolutions.map((r) => {
    const decisions: Record<string, Decision> = {};
    for (const [key, d] of Object.entries(r.decisions as Decisions)) {
      decisions[remapKey(key)] = d.action === 'choose' && d.source !== 'current' ? { ...d, source: doc(d.source) } : d;
    }
    return { ...r, batchId: map(batchMap, r.batchId), workspaceId, revisionId: revOrNull(r.revisionId), decisions };
  });
  const batches = source.documents.batches.map((b) => ({
    ...b,
    id: map(batchMap, b.id),
    workspaceId,
    documentIds: b.documentIds.map(doc).sort(),
    revisionId: revOrNull(b.revisionId),
  }));

  return createExport({ ...source.workspace, id: workspaceId, name }, revisions, source.exportedAt, {
    checkouts,
    submissions,
    batches,
    resolutions,
  });
}
