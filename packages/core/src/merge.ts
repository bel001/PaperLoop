// Three-way merge planning for a review batch: base (each document's
// checkout), current (the latest digital revision), and incoming (the
// submissions). Pure: it never writes, and it never applies part of a batch.

import type { BatchId, DocumentId, ItemId, RevisionId, WorkspaceId } from './ids.ts';
import { applyOperation, normalizeText, type InventoryState, type Item } from './inventory.ts';
import type { DocumentCheckout, DocumentSubmission } from './documents.ts';
import {
  aggregateEffects,
  REASON_MAX,
  type ChangeOutcome,
  type DocumentChange,
  type MergeAppliedOperation,
  type MergeEffect,
  type MergeSource,
  type SetField,
} from './provenance.ts';
import { MAX_QUANTITY } from './quantity.ts';
import { err, ok, type Result } from './result.ts';
import type { Revision } from './revision.ts';

export interface MergeEntry {
  readonly checkout: DocumentCheckout;
  readonly submission: DocumentSubmission;
}

export type Decision =
  | { readonly action: 'accept' }
  | { readonly action: 'allocate'; readonly amount: number; readonly reason?: string }
  | { readonly action: 'reject'; readonly reason: string }
  | { readonly action: 'choose'; readonly source: 'current' | DocumentId };

/** Keyed by `changeKey` (one change) or `fieldKey` (a field conflict). */
export type Decisions = Readonly<Record<string, Decision>>;

export const changeKey = (documentId: DocumentId, index: number): string => `${documentId}#${index}`;
export const fieldKey = (itemId: ItemId, field: SetField): string => `${itemId}/${field}`;

export interface StockRequest {
  readonly key: string;
  readonly documentId: DocumentId;
  readonly requested: number;
  /** Quantity printed on the document (its base revision). */
  readonly baseQuantity: number;
}

export interface FieldProposal {
  readonly key: string;
  readonly documentId: DocumentId;
  readonly base: string | number;
  readonly value: string | number;
}

export type MergeConflict =
  | {
      readonly code: 'stock.combinedInsufficient' | 'stock.insufficientCurrent';
      readonly itemId: ItemId;
      readonly available: number;
      readonly requested: number;
      readonly shortage: number;
      readonly requests: readonly StockRequest[];
    }
  | { readonly code: 'stock.overflow'; readonly itemId: ItemId; readonly current: number; readonly added: number; readonly keys: readonly string[] }
  | {
      readonly code: 'field.divergent';
      readonly itemId: ItemId;
      readonly field: SetField;
      readonly key: string;
      readonly current: string | number;
      readonly proposals: readonly FieldProposal[];
    }
  | { readonly code: 'item.archived' | 'item.missing'; readonly itemId: ItemId; readonly keys: readonly string[] };

export type ConflictCode = MergeConflict['code'];

export type ResolutionIssueCode =
  | 'resolution.unknownChange'
  | 'resolution.invalidAction'
  | 'resolution.amountInvalid'
  | 'resolution.amountExceedsRequest'
  | 'resolution.reasonRequired'
  | 'resolution.insufficientStock'
  | 'resolution.invalidChoice'
  | 'resolution.tooLarge';

export interface ResolutionIssue {
  readonly code: ResolutionIssueCode;
  /** The decision key, or the item ID for item-level issues. */
  readonly key: string;
  readonly details?: Readonly<Record<string, string | number>>;
}

export type MergeErrorCode =
  | 'batch.empty'
  | 'batch.duplicateDocument'
  | 'workspace.archived'
  | 'document.crossWorkspace'
  | 'document.identityMismatch'
  | 'document.notPending'
  | 'base.notAncestor';

export interface MergeError {
  readonly code: MergeErrorCode;
  readonly details?: Readonly<Record<string, string | number>>;
}

export interface PlannedChange {
  readonly key: string;
  readonly documentId: DocumentId;
  readonly index: number;
  readonly change: DocumentChange;
  /** The value printed on the document for this item and field. */
  readonly base: string | number;
  /** The current digital value. Undefined if the item no longer exists. */
  readonly current: string | number | undefined;
  /** Null while the change still needs a decision. */
  readonly outcome: ChangeOutcome | null;
  readonly conflict: ConflictCode | null;
}

export interface ItemPlan {
  readonly itemId: ItemId;
  readonly current: Item | undefined;
  readonly requested: number;
  readonly allocated: number;
  readonly added: number;
  /** Quantity after the merge, if every change of the item is decided. */
  readonly result: number | null;
}

export interface MergePlan {
  readonly workspaceId: WorkspaceId;
  readonly currentRevisionId: RevisionId;
  readonly currentSequence: number;
  /** Sorted. Submission order never matters. */
  readonly documentIds: readonly DocumentId[];
  readonly changes: readonly PlannedChange[];
  readonly items: readonly ItemPlan[];
  readonly conflicts: readonly MergeConflict[];
  readonly issues: readonly ResolutionIssue[];
  /** Decision keys still missing. */
  readonly unresolved: readonly string[];
  readonly ready: boolean;
  readonly sources: readonly MergeSource[];
  readonly effects: readonly MergeEffect[];
  readonly resultState: InventoryState | null;
}

export interface PlanInput {
  readonly workspaceId: WorkspaceId;
  readonly workspaceArchived: boolean;
  readonly current: Revision;
  readonly entries: readonly MergeEntry[];
  readonly decisions: Decisions;
}

const fail = (code: MergeErrorCode, details?: Record<string, string | number>): Result<never, MergeError> =>
  err(details ? { code, details } : { code });

const validReason = (reason: unknown): reason is string =>
  typeof reason === 'string' && normalizeText(reason).length > 0 && reason.length <= REASON_MAX;

interface Slot {
  readonly key: string;
  readonly documentId: DocumentId;
  readonly index: number;
  readonly change: DocumentChange;
  readonly base: string | number;
}

export function planMerge(input: PlanInput): Result<MergePlan, MergeError> {
  const { current, decisions } = input;
  if (input.entries.length === 0) return fail('batch.empty');
  if (input.workspaceArchived) return fail('workspace.archived');
  const entries = [...input.entries].sort((a, b) => (a.checkout.documentId < b.checkout.documentId ? -1 : 1));
  for (let i = 0; i < entries.length; i++) {
    const { checkout, submission } = entries[i]!;
    if (i > 0 && entries[i - 1]!.checkout.documentId === checkout.documentId) return fail('batch.duplicateDocument', { documentId: checkout.documentId });
    if (checkout.workspaceId !== input.workspaceId || submission.workspaceId !== input.workspaceId) {
      return fail('document.crossWorkspace', { documentId: checkout.documentId });
    }
    if (
      submission.documentId !== checkout.documentId ||
      submission.branchId !== checkout.branchId ||
      submission.baseRevisionId !== checkout.baseRevisionId
    ) {
      return fail('document.identityMismatch', { documentId: checkout.documentId });
    }
    if (checkout.status !== 'submitted') return fail('document.notPending', { documentId: checkout.documentId });
    if (checkout.baseSequence > current.sequence) return fail('base.notAncestor', { documentId: checkout.documentId });
  }

  // Group changes by item.
  const slotsByItem = new Map<ItemId, Slot[]>();
  const knownKeys = new Set<string>();
  for (const { checkout, submission } of entries) {
    submission.changes.forEach((change, index) => {
      const line = checkout.lines.find((l) => l.itemId === change.itemId);
      const base = change.kind === 'set' ? (line?.[change.field] ?? '') : (line?.quantity ?? 0);
      const key = changeKey(checkout.documentId, index);
      knownKeys.add(key);
      const list = slotsByItem.get(change.itemId) ?? [];
      list.push({ key, documentId: checkout.documentId, index, change, base });
      slotsByItem.set(change.itemId, list);
    });
  }

  const outcomes = new Map<string, ChangeOutcome | null>();
  const conflictOf = new Map<string, ConflictCode>();
  const conflicts: MergeConflict[] = [];
  const issues: ResolutionIssue[] = [];
  const unresolved: string[] = [];
  const items: ItemPlan[] = [];
  const issue = (code: ResolutionIssueCode, key: string, details?: Record<string, string | number>) =>
    issues.push(details ? { code, key, details } : { code, key });

  const itemIds = [...slotsByItem.keys()].sort();
  for (const itemId of itemIds) {
    const slots = slotsByItem.get(itemId)!;
    const item = current.state.items[itemId];

    if (!item || item.archived) {
      const code = item ? 'item.archived' : 'item.missing';
      conflicts.push({ code, itemId, keys: slots.map((s) => s.key) });
      for (const slot of slots) {
        conflictOf.set(slot.key, code);
        const decision = decisions[slot.key];
        if (!decision) {
          outcomes.set(slot.key, null);
          unresolved.push(slot.key);
        } else if (decision.action === 'reject' && validReason(decision.reason)) {
          outcomes.set(slot.key, { status: 'rejected', reason: normalizeText(decision.reason) });
        } else {
          outcomes.set(slot.key, null);
          issue(decision.action === 'reject' ? 'resolution.reasonRequired' : 'resolution.invalidAction', slot.key);
        }
      }
      items.push({ itemId, current: item, requested: 0, allocated: 0, added: 0, result: null });
      continue;
    }

    // ---- withdrawals: never more than the current stock in total ----
    const withdrawals = slots.filter((s) => s.change.kind === 'withdraw');
    const requested = withdrawals.reduce((sum, s) => sum + (s.change as { amount: number }).amount, 0);
    const shortage = requested > item.quantity;
    if (shortage) {
      conflicts.push({
        code: withdrawals.length > 1 ? 'stock.combinedInsufficient' : 'stock.insufficientCurrent',
        itemId,
        available: item.quantity,
        requested,
        shortage: requested - item.quantity,
        requests: withdrawals.map((s) => ({
          key: s.key,
          documentId: s.documentId,
          requested: (s.change as { amount: number }).amount,
          baseQuantity: s.base as number,
        })),
      });
    }
    let allocated = 0;
    let decidedAll = true;
    for (const slot of withdrawals) {
      const amount = (slot.change as { amount: number }).amount;
      if (shortage) conflictOf.set(slot.key, withdrawals.length > 1 ? 'stock.combinedInsufficient' : 'stock.insufficientCurrent');
      const decision = decisions[slot.key];
      let outcome: ChangeOutcome | null = null;
      if (!decision) {
        if (shortage) {
          unresolved.push(slot.key);
          decidedAll = false;
        } else outcome = { status: 'applied', amount };
      } else if (decision.action === 'accept') {
        outcome = { status: 'applied', amount };
      } else if (decision.action === 'allocate') {
        const value = decision.amount;
        const reason = decision.reason === undefined ? '' : normalizeText(decision.reason);
        if (!Number.isSafeInteger(value) || value < 0) issue('resolution.amountInvalid', slot.key);
        else if (value > amount) issue('resolution.amountExceedsRequest', slot.key, { requested: amount, allocated: value });
        else if (reason.length > REASON_MAX) issue('resolution.reasonRequired', slot.key);
        else if (value === 0) {
          if (reason) outcome = { status: 'rejected', reason };
          else issue('resolution.reasonRequired', slot.key);
        } else outcome = reason ? { status: 'applied', amount: value, reason } : { status: 'applied', amount: value };
        if (!outcome) decidedAll = false;
      } else if (decision.action === 'reject') {
        if (validReason(decision.reason)) outcome = { status: 'rejected', reason: normalizeText(decision.reason) };
        else {
          issue('resolution.reasonRequired', slot.key);
          decidedAll = false;
        }
      } else {
        issue('resolution.invalidAction', slot.key);
        decidedAll = false;
      }
      if (outcome?.status === 'applied' && 'amount' in outcome) allocated += outcome.amount;
      outcomes.set(slot.key, outcome);
    }
    if (allocated > item.quantity) issue('resolution.insufficientStock', itemId, { available: item.quantity, allocated });

    // ---- additions: applied after withdrawals; never available in this batch ----
    const additions = slots.filter((s) => s.change.kind === 'add');
    const offered = additions.reduce((sum, s) => sum + (s.change as { amount: number }).amount, 0);
    const overflow = item.quantity + offered > MAX_QUANTITY;
    if (overflow) conflicts.push({ code: 'stock.overflow', itemId, current: item.quantity, added: offered, keys: additions.map((s) => s.key) });
    let added = 0;
    for (const slot of additions) {
      const amount = (slot.change as { amount: number }).amount;
      if (overflow) conflictOf.set(slot.key, 'stock.overflow');
      const decision = decisions[slot.key];
      let outcome: ChangeOutcome | null = null;
      if (!decision) {
        if (overflow) {
          unresolved.push(slot.key);
          decidedAll = false;
        } else outcome = { status: 'applied', amount };
      } else if (decision.action === 'accept') outcome = { status: 'applied', amount };
      else if (decision.action === 'reject' && validReason(decision.reason)) outcome = { status: 'rejected', reason: normalizeText(decision.reason) };
      else {
        issue(decision.action === 'reject' ? 'resolution.reasonRequired' : 'resolution.invalidAction', slot.key);
        decidedAll = false;
      }
      if (outcome?.status === 'applied' && 'amount' in outcome) added += outcome.amount;
      outcomes.set(slot.key, outcome);
    }
    const result = item.quantity - allocated + added;
    if (decidedAll && result > MAX_QUANTITY) issue('resolution.tooLarge', itemId, { result });

    // ---- field assignments: three-way per field ----
    for (const field of ['name', 'minimum'] as const) {
      const sets = slots.filter((s) => s.change.kind === 'set' && s.change.field === field);
      if (sets.length === 0) continue;
      const currentValue = item[field];
      const valueOf = (s: Slot) => (s.change as { value: string | number }).value;
      // A value equal to the printed one or to the current one changes nothing.
      const active = sets.filter((s) => valueOf(s) !== s.base && valueOf(s) !== currentValue);
      for (const s of sets) if (!active.includes(s)) outcomes.set(s.key, { status: 'unchanged' });
      if (active.length === 0) continue;
      const distinct = new Set(active.map(valueOf));
      const digitalChanged = active.some((s) => s.base !== currentValue);
      const key = fieldKey(itemId, field);
      if (distinct.size === 1 && !digitalChanged) {
        for (const s of active) {
          const decision = decisions[s.key];
          if (!decision || decision.action === 'accept') outcomes.set(s.key, { status: 'applied', value: valueOf(s) });
          else if (decision.action === 'reject' && validReason(decision.reason)) outcomes.set(s.key, { status: 'rejected', reason: normalizeText(decision.reason) });
          else {
            outcomes.set(s.key, null);
            issue(decision.action === 'reject' ? 'resolution.reasonRequired' : 'resolution.invalidAction', s.key);
          }
        }
        continue;
      }
      // Divergent: the newest value must never win by default.
      knownKeys.add(key);
      conflicts.push({
        code: 'field.divergent',
        itemId,
        field,
        key,
        current: currentValue,
        proposals: active.map((s) => ({ key: s.key, documentId: s.documentId, base: s.base, value: valueOf(s) })),
      });
      for (const s of active) {
        conflictOf.set(s.key, 'field.divergent');
        if (decisions[s.key]) issue('resolution.invalidAction', s.key);
      }
      const choice = decisions[key];
      if (!choice) {
        unresolved.push(key);
        for (const s of active) outcomes.set(s.key, null);
      } else if (choice.action !== 'choose') {
        issue('resolution.invalidAction', key);
        for (const s of active) outcomes.set(s.key, null);
      } else if (choice.source === 'current') {
        for (const s of active) outcomes.set(s.key, { status: 'superseded' });
      } else {
        const chosen = active.find((s) => s.documentId === choice.source);
        if (!chosen) {
          issue('resolution.invalidChoice', key);
          for (const s of active) outcomes.set(s.key, null);
        } else {
          const value = valueOf(chosen);
          for (const s of active) outcomes.set(s.key, valueOf(s) === value ? { status: 'applied', value } : { status: 'superseded' });
        }
      }
    }

    items.push({ itemId, current: item, requested, allocated, added, result: decidedAll ? result : null });
  }

  for (const key of Object.keys(decisions)) if (!knownKeys.has(key)) issue('resolution.unknownChange', key);

  const changes: PlannedChange[] = [];
  const sources: MergeSource[] = [];
  for (const { checkout, submission } of entries) {
    const list: ChangeOutcome[] = [];
    submission.changes.forEach((change, index) => {
      const key = changeKey(checkout.documentId, index);
      const slot = slotsByItem.get(change.itemId)!.find((s) => s.key === key)!;
      const item = current.state.items[change.itemId];
      const outcome = outcomes.get(key) ?? null;
      changes.push({
        key,
        documentId: checkout.documentId,
        index,
        change,
        base: slot.base,
        current: item ? (change.kind === 'set' ? item[change.field] : item.quantity) : undefined,
        outcome,
        conflict: conflictOf.get(key) ?? null,
      });
      if (outcome) list.push(outcome);
    });
    sources.push({
      documentId: checkout.documentId,
      branchId: checkout.branchId,
      baseRevisionId: checkout.baseRevisionId,
      fingerprint: submission.fingerprint,
      entryMethod: submission.entryMethod,
      ...(submission.scan ? { scan: submission.scan } : {}),
      note: submission.note,
      changes: submission.changes,
      outcomes: list,
    });
  }

  let ready = issues.length === 0 && unresolved.length === 0;
  let effects: MergeEffect[] = [];
  let resultState: InventoryState | null = null;
  if (ready) {
    const aggregated = aggregateEffects(sources);
    const applied = aggregated.ok
      ? applyOperation(current.state, { type: 'merge.applied', batchId: 'bat_plan-check' as BatchId, sources, effects: aggregated.value })
      : null;
    if (aggregated.ok && applied?.ok) {
      effects = aggregated.value;
      resultState = applied.value;
    } else {
      ready = false;
      issue('resolution.insufficientStock', 'batch');
    }
  }

  return ok({
    workspaceId: input.workspaceId,
    currentRevisionId: current.id,
    currentSequence: current.sequence,
    documentIds: entries.map((e) => e.checkout.documentId),
    changes,
    items,
    conflicts,
    issues,
    unresolved,
    ready,
    sources: ready ? sources : [],
    effects,
    resultState,
  });
}

/** The operator's decisions for one batch, stored apart from the submissions. */
export interface MergeResolution {
  readonly batchId: BatchId;
  readonly workspaceId: WorkspaceId;
  readonly decisions: Decisions;
  readonly updatedAt: string;
  /** Set once, when the batch is merged. */
  readonly confirmedAt: string | null;
  readonly revisionId: RevisionId | null;
}

/** The operation to commit for a ready plan. */
export function buildMergeOperation(plan: MergePlan, batchId: BatchId): Result<MergeAppliedOperation, 'merge.notReady'> {
  if (!plan.ready) return err('merge.notReady');
  return ok({ type: 'merge.applied', batchId, sources: plan.sources, effects: plan.effects });
}

/** Final document status after a merge: rejected if nothing of it was applied. */
export function documentOutcome(source: MergeSource): 'merged' | 'rejected' {
  return source.changes.length > 0 && source.outcomes.every((o) => o.status === 'rejected') ? 'rejected' : 'merged';
}
