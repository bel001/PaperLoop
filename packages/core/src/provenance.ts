// The `merge.applied` operation: what a confirmed review batch did, and where
// every change came from. It must be replayable from the previous snapshot
// alone, so it records both the original changes with their outcomes
// (provenance) and the aggregated per-item effects (state transition), and
// replay checks that the two agree.

import { canonicalJson } from './canonical.ts';
import {
  isBatchId,
  isBranchId,
  isDocumentId,
  isItemId,
  isRevisionId,
  type BatchId,
  type BranchId,
  type DocumentId,
  type ItemId,
  type RevisionId,
} from './ids.ts';
import { MAX_QUANTITY, validateQuantity } from './quantity.ts';
import { err, ok, type Result } from './result.ts';

/** Item fields a paper document may assign. Units and SKUs are not editable on paper. */
export const SET_FIELDS = ['name', 'minimum'] as const;
export type SetField = (typeof SET_FIELDS)[number];

/** One explicit change written on a document. Amounts are deltas; `set` assigns. */
export type DocumentChange =
  | { readonly kind: 'withdraw'; readonly itemId: ItemId; readonly amount: number }
  | { readonly kind: 'add'; readonly itemId: ItemId; readonly amount: number }
  | { readonly kind: 'set'; readonly itemId: ItemId; readonly field: 'name'; readonly value: string }
  | { readonly kind: 'set'; readonly itemId: ItemId; readonly field: 'minimum'; readonly value: number };

/** How a document entered the system. Phase 05 will add 'scan'. */
export type EntryMethod = 'manual';

/** What the merge did with one change. */
export type ChangeOutcome =
  | { readonly status: 'applied'; readonly amount: number; readonly reason?: string }
  | { readonly status: 'applied'; readonly value: string | number }
  | { readonly status: 'unchanged' }
  | { readonly status: 'superseded' }
  | { readonly status: 'rejected'; readonly reason: string };

export interface MergeSource {
  readonly documentId: DocumentId;
  readonly branchId: BranchId;
  readonly baseRevisionId: RevisionId;
  readonly fingerprint: string;
  readonly entryMethod: EntryMethod;
  readonly note: string;
  /** The original submitted changes, unchanged. */
  readonly changes: readonly DocumentChange[];
  /** One outcome per change, same order. */
  readonly outcomes: readonly ChangeOutcome[];
}

export interface MergeEffect {
  readonly itemId: ItemId;
  readonly withdrawn: number;
  readonly added: number;
  readonly set: { readonly name?: string; readonly minimum?: number };
}

export interface MergeAppliedOperation {
  readonly type: 'merge.applied';
  readonly batchId: BatchId;
  /** Sorted by document ID. */
  readonly sources: readonly MergeSource[];
  /** Sorted by item ID. Only items that change. */
  readonly effects: readonly MergeEffect[];
}

export const REASON_MAX = 280;

const isOutcomeConsistent = (change: DocumentChange, outcome: ChangeOutcome): boolean => {
  switch (outcome.status) {
    case 'rejected':
      return outcome.reason.trim().length > 0 && outcome.reason.length <= REASON_MAX;
    case 'unchanged':
    case 'superseded':
      return change.kind === 'set';
    case 'applied':
      if ('value' in outcome) return change.kind === 'set' && outcome.value === change.value;
      if (change.kind === 'set') return false;
      if (outcome.reason !== undefined && outcome.reason.length > REASON_MAX) return false;
      if (!Number.isSafeInteger(outcome.amount) || outcome.amount < 1) return false;
      // Additions are accepted or rejected as a whole; withdrawals may be partial.
      return change.kind === 'add' ? outcome.amount === change.amount : outcome.amount <= change.amount;
  }
};

/**
 * Aggregates the applied outcomes of every source into per-item effects.
 * Fails if an outcome does not match its change, if sources are unsorted or
 * repeated, or if two sources assign different values to the same field.
 */
export function aggregateEffects(sources: readonly MergeSource[]): Result<MergeEffect[], 'operation.invalid'> {
  const byItem = new Map<ItemId, { withdrawn: number; added: number; set: { name?: string; minimum?: number } }>();
  let previous = '';
  for (const source of sources) {
    if (source.documentId <= previous) return err('operation.invalid');
    previous = source.documentId;
    if (source.outcomes.length !== source.changes.length) return err('operation.invalid');
    for (let i = 0; i < source.changes.length; i++) {
      const change = source.changes[i]!;
      const outcome = source.outcomes[i]!;
      if (!isOutcomeConsistent(change, outcome)) return err('operation.invalid');
      if (outcome.status !== 'applied') continue;
      const entry = byItem.get(change.itemId) ?? { withdrawn: 0, added: 0, set: {} };
      if ('value' in outcome && change.kind === 'set') {
        const existing = entry.set[change.field];
        if (existing !== undefined && existing !== outcome.value) return err('operation.invalid');
        if (change.field === 'name') entry.set.name = change.value;
        else entry.set.minimum = change.value;
      } else if ('amount' in outcome) {
        if (change.kind === 'withdraw') entry.withdrawn += outcome.amount;
        else entry.added += outcome.amount;
        // Sums of bounded values stay far below Number.MAX_SAFE_INTEGER, but
        // the totals themselves must also respect the quantity bound.
        if (entry.withdrawn > MAX_QUANTITY || entry.added > MAX_QUANTITY) return err('operation.invalid');
      }
      byItem.set(change.itemId, entry);
    }
  }
  return ok(
    [...byItem.entries()]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([itemId, e]) => ({ itemId, withdrawn: e.withdrawn, added: e.added, set: e.set })),
  );
}

// ---------- shape validation for untrusted input (imports) ----------

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const hasOnly = (v: Rec, keys: readonly string[]) => Object.keys(v).every((k) => keys.includes(k));
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

export function isDocumentChangeShape(v: unknown): v is DocumentChange {
  if (!isRec(v) || !isItemId(v['itemId'])) return false;
  if (v['kind'] === 'withdraw' || v['kind'] === 'add') {
    return hasOnly(v, ['kind', 'itemId', 'amount']) && validateQuantity(v['amount'], { allowZero: false }) === null;
  }
  if (v['kind'] !== 'set' || !hasOnly(v, ['kind', 'itemId', 'field', 'value'])) return false;
  if (v['field'] === 'name') return isText(v['value'], 480);
  if (v['field'] === 'minimum') return validateQuantity(v['value'], { allowZero: true }) === null;
  return false;
}

function isOutcomeShape(v: unknown): v is ChangeOutcome {
  if (!isRec(v)) return false;
  switch (v['status']) {
    case 'unchanged':
    case 'superseded':
      return hasOnly(v, ['status']);
    case 'rejected':
      return hasOnly(v, ['status', 'reason']) && isText(v['reason'], REASON_MAX);
    case 'applied':
      if ('value' in v) return hasOnly(v, ['status', 'value']) && (isText(v['value'], 480) || typeof v['value'] === 'number');
      return (
        hasOnly(v, ['status', 'amount', 'reason']) &&
        typeof v['amount'] === 'number' &&
        (v['reason'] === undefined || isText(v['reason'], REASON_MAX))
      );
    default:
      return false;
  }
}

function isSourceShape(v: unknown): v is MergeSource {
  return (
    isRec(v) &&
    hasOnly(v, ['documentId', 'branchId', 'baseRevisionId', 'fingerprint', 'entryMethod', 'note', 'changes', 'outcomes']) &&
    isDocumentId(v['documentId']) &&
    isBranchId(v['branchId']) &&
    isRevisionId(v['baseRevisionId']) &&
    isText(v['fingerprint'], 64) &&
    v['entryMethod'] === 'manual' &&
    isText(v['note'], REASON_MAX * 2) &&
    Array.isArray(v['changes']) &&
    v['changes'].length <= 1000 &&
    v['changes'].every(isDocumentChangeShape) &&
    Array.isArray(v['outcomes']) &&
    v['outcomes'].every(isOutcomeShape)
  );
}

function isEffectShape(v: unknown): v is MergeEffect {
  if (!isRec(v) || !hasOnly(v, ['itemId', 'withdrawn', 'added', 'set']) || !isItemId(v['itemId'])) return false;
  const set = v['set'];
  return (
    Number.isSafeInteger(v['withdrawn']) &&
    Number.isSafeInteger(v['added']) &&
    isRec(set) &&
    hasOnly(set, ['name', 'minimum']) &&
    (set['name'] === undefined || isText(set['name'], 480)) &&
    (set['minimum'] === undefined || typeof set['minimum'] === 'number')
  );
}

export function isMergeOperationShape(v: Rec): boolean {
  return (
    hasOnly(v, ['type', 'batchId', 'sources', 'effects']) &&
    isBatchId(v['batchId']) &&
    Array.isArray(v['sources']) &&
    v['sources'].length > 0 &&
    v['sources'].length <= 500 &&
    v['sources'].every(isSourceShape) &&
    Array.isArray(v['effects']) &&
    v['effects'].every(isEffectShape)
  );
}

/** Stable text of the effects, for comparing a stored operation with a recomputed one. */
export const effectsKey = (effects: readonly MergeEffect[]): string => canonicalJson(effects);
