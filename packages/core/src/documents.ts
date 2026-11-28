// Physical documents as branches: a checkout is issued from one immutable
// revision, and its returned content is a submission (a structured change
// set). Everything here validates untrusted input and writes nothing.

import { canonicalJson } from './canonical.ts';
import {
  isBranchId,
  isDocumentId,
  isItemId,
  isRevisionId,
  isWorkspaceId,
  type BatchId,
  type BranchId,
  type DocumentId,
  type ItemId,
  type RevisionId,
  type WorkspaceId,
} from './ids.ts';
import { LIMITS, normalizeText } from './inventory.ts';
import { isDocumentChangeShape, isScanEvidenceShape, REASON_MAX, type DocumentChange, type EntryMethod, type ScanEvidence } from './provenance.ts';
import { validateQuantity, type QuantityErrorCode } from './quantity.ts';
import { err, ok, type Result } from './result.ts';
import type { Revision } from './revision.ts';
import type { UnitCode } from './units.ts';

export const DOCUMENT_SCHEMA_VERSION = 1;
export const MAX_DOCUMENT_ITEMS = 50;
/** withdraw, add, set name, set minimum. */
export const MAX_CHANGES_PER_ITEM = 4;
export const DOCUMENT_LOCALES = ['en', 'es'] as const;
export type DocumentLocale = (typeof DOCUMENT_LOCALES)[number];

/**
 * open → submitted → merged | rejected, and open → cancelled.
 * merged, rejected, and cancelled are final.
 */
export const DOCUMENT_STATUSES = ['open', 'submitted', 'merged', 'rejected', 'cancelled'] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** Immutable copy of an item's values in the base revision, as printed. */
export interface CheckoutLine {
  readonly itemId: ItemId;
  readonly name: string;
  readonly sku: string;
  readonly unit: UnitCode;
  readonly quantity: number;
  readonly minimum: number;
}

export interface DocumentCheckout {
  readonly documentId: DocumentId;
  readonly branchId: BranchId;
  readonly workspaceId: WorkspaceId;
  readonly baseRevisionId: RevisionId;
  readonly baseSequence: number;
  readonly schemaVersion: typeof DOCUMENT_SCHEMA_VERSION;
  readonly locale: DocumentLocale;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly status: DocumentStatus;
  readonly lines: readonly CheckoutLine[];
  /** The merge revision that processed the document, once merged or rejected. */
  readonly mergedRevisionId: RevisionId | null;
}

/** What the returned document says, as transcribed. Identity is repeated and checked. */
export interface SubmissionPayload {
  readonly documentId: DocumentId;
  readonly branchId: BranchId;
  readonly workspaceId: WorkspaceId;
  readonly baseRevisionId: RevisionId;
  readonly schemaVersion: typeof DOCUMENT_SCHEMA_VERSION;
  readonly entryMethod: EntryMethod;
  /** Normalized and sorted by (itemId, kind, field). */
  readonly changes: readonly DocumentChange[];
  readonly note: string;
  /** Present exactly when `entryMethod` is 'scan'. */
  readonly scan?: ScanEvidence;
}

export interface DocumentSubmission extends SubmissionPayload {
  /** FNV-1a 64-bit of the canonical payload. Detects accidental differences, not forgery. */
  readonly fingerprint: string;
  readonly receivedAt: string;
}

export interface ReviewBatch {
  readonly id: BatchId;
  readonly workspaceId: WorkspaceId;
  readonly status: 'draft' | 'merged' | 'discarded';
  readonly documentIds: readonly DocumentId[];
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly revisionId: RevisionId | null;
}

export type DocumentErrorCode =
  | QuantityErrorCode
  | 'checkout.noItems'
  | 'checkout.tooManyItems'
  | 'checkout.duplicateItem'
  | 'checkout.itemUnavailable'
  | 'checkout.invalidLocale'
  | 'base.missing'
  | 'base.notAncestor'
  | 'document.unknown'
  | 'document.crossWorkspace'
  | 'document.notOpen'
  | 'document.cancelled'
  | 'submission.shape'
  | 'submission.identityMismatch'
  | 'submission.itemNotInDocument'
  | 'submission.duplicateChange'
  | 'submission.unsupportedField'
  | 'submission.tooManyChanges'
  | 'submission.payloadMismatch'
  | 'scan.evidence'
  | 'scan.mismatch'
  | 'name.empty'
  | 'name.tooLong'
  | 'note.tooLong';

export interface DocumentError {
  readonly code: DocumentErrorCode;
  readonly details?: Readonly<Record<string, string | number>>;
}

const fail = (code: DocumentErrorCode, details?: Record<string, string | number>): Result<never, DocumentError> =>
  err(details ? { code, details } : { code });

// ---------- checkouts ----------

export interface CheckoutInput {
  readonly workspaceId: WorkspaceId;
  readonly base: Revision;
  /** Sequence of the workspace's current revision. The base must not be newer. */
  readonly currentSequence: number;
  readonly itemIds: readonly ItemId[];
  readonly locale: DocumentLocale;
}

export interface CheckoutStamp {
  readonly documentId: DocumentId;
  readonly branchId: BranchId;
  readonly createdAt: string;
}

export function createCheckout(input: CheckoutInput, stamp: CheckoutStamp): Result<DocumentCheckout, DocumentError> {
  const { base } = input;
  if (base.workspaceId !== input.workspaceId) return fail('base.missing');
  if (base.sequence > input.currentSequence) return fail('base.notAncestor');
  if (!(DOCUMENT_LOCALES as readonly string[]).includes(input.locale)) return fail('checkout.invalidLocale');
  if (input.itemIds.length === 0) return fail('checkout.noItems');
  if (input.itemIds.length > MAX_DOCUMENT_ITEMS) return fail('checkout.tooManyItems', { max: MAX_DOCUMENT_ITEMS });
  if (new Set(input.itemIds).size !== input.itemIds.length) return fail('checkout.duplicateItem');
  const lines: CheckoutLine[] = [];
  for (const itemId of input.itemIds) {
    const item = base.state.items[itemId];
    if (!item || item.archived) return fail('checkout.itemUnavailable', { itemId });
    lines.push({ itemId, name: item.name, sku: item.sku, unit: item.unit, quantity: item.quantity, minimum: item.minimum });
  }
  return ok({
    documentId: stamp.documentId,
    branchId: stamp.branchId,
    workspaceId: input.workspaceId,
    baseRevisionId: base.id,
    baseSequence: base.sequence,
    schemaVersion: DOCUMENT_SCHEMA_VERSION,
    locale: input.locale,
    createdAt: stamp.createdAt,
    updatedAt: stamp.createdAt,
    status: 'open',
    lines,
    mergedRevisionId: null,
  });
}

/** True if the lines are exactly the base revision's values for those items. */
export function linesMatchBase(checkout: DocumentCheckout, base: Revision): boolean {
  if (base.id !== checkout.baseRevisionId || base.sequence !== checkout.baseSequence) return false;
  return checkout.lines.every((line) => {
    const item = base.state.items[line.itemId];
    return (
      !!item &&
      !item.archived &&
      item.name === line.name &&
      item.sku === line.sku &&
      item.unit === line.unit &&
      item.quantity === line.quantity &&
      item.minimum === line.minimum
    );
  });
}

// ---------- submissions ----------

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v);
const PAYLOAD_KEYS = ['documentId', 'branchId', 'workspaceId', 'baseRevisionId', 'schemaVersion', 'entryMethod', 'changes', 'note', 'scan'];

/**
 * Scan evidence must describe this document: one entry per line and field, in
 * document order, whose confirmed values are exactly the submitted amounts.
 * A scanned page only carries withdrawals and additions.
 */
function scanMatches(checkout: DocumentCheckout, scan: ScanEvidence, changes: readonly DocumentChange[]): boolean {
  const expected = checkout.lines.flatMap((l) => (['withdraw', 'add'] as const).map((field) => `${l.itemId}:${field}`));
  if (scan.fields.length !== expected.length || scan.fields.some((f, i) => `${f.itemId}:${f.field}` !== expected[i])) return false;
  if (changes.some((c) => c.kind === 'set')) return false;
  const amounts = new Map(changes.map((c) => [`${c.itemId}:${c.kind}`, c.kind === 'set' ? 0 : c.amount]));
  return scan.fields.every((f) => (amounts.get(`${f.itemId}:${f.field}`) ?? 0) === f.final);
}

const changeSortKey = (c: DocumentChange) => `${c.itemId}\u0000${c.kind}\u0000${c.kind === 'set' ? c.field : ''}`;
const byKey = (a: DocumentChange, b: DocumentChange) => {
  const ka = changeSortKey(a);
  const kb = changeSortKey(b);
  return ka < kb ? -1 : ka > kb ? 1 : 0;
};

/**
 * Validates an untrusted submission against its checkout and returns the
 * normalized payload (text trimmed, changes sorted). Checks identity, shape,
 * that every item is on the document, quantity bounds, supported fields, and
 * at most one change per item, kind, and field.
 */
export function parseSubmission(checkout: DocumentCheckout, input: unknown): Result<SubmissionPayload, DocumentError> {
  if (!isRec(input) || !Object.keys(input).every((k) => PAYLOAD_KEYS.includes(k))) return fail('submission.shape');
  if (!isDocumentId(input['documentId']) || !isBranchId(input['branchId']) || !isWorkspaceId(input['workspaceId']) || !isRevisionId(input['baseRevisionId'])) {
    return fail('submission.shape');
  }
  for (const field of ['documentId', 'branchId', 'workspaceId', 'baseRevisionId'] as const) {
    if (input[field] !== checkout[field]) return fail('submission.identityMismatch', { field });
  }
  const entryMethod = input['entryMethod'];
  if (input['schemaVersion'] !== DOCUMENT_SCHEMA_VERSION || (entryMethod !== 'manual' && entryMethod !== 'scan')) return fail('submission.shape');
  if (entryMethod === 'manual' ? 'scan' in input : !isScanEvidenceShape(input['scan'])) return fail(entryMethod === 'manual' ? 'submission.shape' : 'scan.evidence');
  const note = input['note'] ?? '';
  if (typeof note !== 'string') return fail('submission.shape');
  if (normalizeText(note).length > REASON_MAX) return fail('note.tooLong');
  const changes = input['changes'];
  if (!Array.isArray(changes)) return fail('submission.shape');
  // At most one withdraw, one add, and one set per field: 4 changes per item.
  // (A limit of 3 per item was a bug found by property P11, seed 20261204.)
  if (changes.length > checkout.lines.length * MAX_CHANGES_PER_ITEM) return fail('submission.tooManyChanges');

  const onDocument = new Set<string>(checkout.lines.map((l) => l.itemId));
  const seen = new Set<string>();
  const normalized: DocumentChange[] = [];
  for (let index = 0; index < changes.length; index++) {
    const raw: unknown = changes[index];
    if (!isRec(raw) || !isItemId(raw['itemId'])) return fail('submission.shape', { index });
    if (!onDocument.has(raw['itemId'])) return fail('submission.itemNotInDocument', { index, itemId: raw['itemId'] });
    if (raw['kind'] === 'withdraw' || raw['kind'] === 'add') {
      const code = validateQuantity(raw['amount'], { allowZero: false });
      if (code) return fail(code, { index, field: 'amount' });
    } else if (raw['kind'] === 'set') {
      if (raw['field'] !== 'name' && raw['field'] !== 'minimum') return fail('submission.unsupportedField', { index });
      if (raw['field'] === 'name') {
        if (typeof raw['value'] !== 'string') return fail('submission.shape', { index });
        const name = normalizeText(raw['value']);
        if (!name) return fail('name.empty', { index });
        if (name.length > LIMITS.name) return fail('name.tooLong', { index });
      } else {
        const code = validateQuantity(raw['value'], { allowZero: true });
        if (code) return fail(code, { index, field: 'minimum' });
      }
    } else {
      return fail('submission.shape', { index });
    }
    if (!isDocumentChangeShape(raw)) return fail('submission.shape', { index });
    const change: DocumentChange =
      raw.kind === 'set' && raw.field === 'name' ? { ...raw, value: normalizeText(raw.value) } : raw.kind === 'set' ? { ...raw, value: raw.value + 0 } : { ...raw };
    const key = changeSortKey(change);
    if (seen.has(key)) return fail('submission.duplicateChange', { index });
    seen.add(key);
    normalized.push(change);
  }
  normalized.sort(byKey);
  const common = {
    documentId: checkout.documentId,
    branchId: checkout.branchId,
    workspaceId: checkout.workspaceId,
    baseRevisionId: checkout.baseRevisionId,
    schemaVersion: DOCUMENT_SCHEMA_VERSION as typeof DOCUMENT_SCHEMA_VERSION,
    changes: normalized,
    note: normalizeText(note),
  };
  if (entryMethod === 'manual') return ok({ ...common, entryMethod: 'manual' });
  const scan = input['scan'] as ScanEvidence;
  if (!scanMatches(checkout, scan, normalized)) return fail('scan.mismatch');
  return ok({ ...common, entryMethod: 'scan', scan });
}

// Manual payloads keep the exact Phase 04 key set, so their canonical text
// and stored fingerprints are unchanged.
const payloadOf = (s: SubmissionPayload): SubmissionPayload => ({
  documentId: s.documentId,
  branchId: s.branchId,
  workspaceId: s.workspaceId,
  baseRevisionId: s.baseRevisionId,
  schemaVersion: s.schemaVersion,
  entryMethod: s.entryMethod,
  changes: s.changes,
  note: s.note,
  ...(s.scan ? { scan: s.scan } : {}),
});

/** Canonical text of a normalized payload, evidence included: equal payloads give equal text. */
export const payloadKey = (payload: SubmissionPayload): string => canonicalJson(payloadOf(payload));

/**
 * Canonical text of what a document says: identity, changes, and note. It
 * ignores how the content was entered (typed or scanned) and the scan
 * evidence, so rescanning a page, or scanning one that was typed in, is
 * recognized as the same content.
 */
export const contentKey = (payload: SubmissionPayload): string =>
  canonicalJson({
    documentId: payload.documentId,
    branchId: payload.branchId,
    workspaceId: payload.workspaceId,
    baseRevisionId: payload.baseRevisionId,
    schemaVersion: payload.schemaVersion,
    changes: payload.changes,
    note: payload.note,
  });

/** FNV-1a, 64 bits, over UTF-16 code units. Not a cryptographic hash. */
export function fnv1a64(text: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i));
    hash = (hash * prime) & mask;
  }
  return hash.toString(16).padStart(16, '0');
}

export const fingerprintOf = (payload: SubmissionPayload): string => fnv1a64(payloadKey(payload));

export type ReceiveResult =
  | { readonly status: 'recorded'; readonly submission: DocumentSubmission }
  | { readonly status: 'duplicate'; readonly submission: DocumentSubmission };

/**
 * Idempotent intake. The same content (after normalization) returns the
 * stored submission as a duplicate, whatever the document's status and
 * whether either copy was typed or scanned; different content for a
 * document that already has a submission is refused.
 *
 * The decision compares canonical content text (`contentKey`). The FNV-1a
 * fingerprint is never used for it: a 64-bit hash can collide, and a stored
 * fingerprint could be corrupted. Tests P17 and the persistence integrity
 * tests forge fingerprints to prove this.
 */
export function receiveSubmission(
  checkout: DocumentCheckout,
  existing: DocumentSubmission | null,
  input: unknown,
  receivedAt: string,
): Result<ReceiveResult, DocumentError> {
  const parsed = parseSubmission(checkout, input);
  if (!parsed.ok) return parsed;
  if (existing) {
    return contentKey(existing) === contentKey(parsed.value) ? ok({ status: 'duplicate', submission: existing }) : fail('submission.payloadMismatch');
  }
  if (checkout.status === 'cancelled') return fail('document.cancelled');
  if (checkout.status !== 'open') return fail('document.notOpen');
  return ok({ status: 'recorded', submission: { ...parsed.value, fingerprint: fingerprintOf(parsed.value), receivedAt } });
}

/** True if a stored submission is internally consistent (normalized and fingerprinted). */
export function isSubmissionIntact(checkout: DocumentCheckout, submission: DocumentSubmission): boolean {
  const parsed = parseSubmission(checkout, payloadOf(submission));
  return parsed.ok && payloadKey(parsed.value) === payloadKey(submission) && fingerprintOf(parsed.value) === submission.fingerprint;
}
