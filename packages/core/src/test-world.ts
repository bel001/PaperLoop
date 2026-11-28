// Test-only harness: a workspace history driven through the production
// domain functions, with the same status rules the repository applies.
// Not exported from index.ts.

import { createCheckout, receiveSubmission, type DocumentCheckout, type DocumentLocale, type DocumentSubmission, type ReviewBatch } from './documents.ts';
import { createExport, type WorkspaceExport } from './exchange.ts';
import { sequentialIdGenerator, type BatchId, type DocumentId, type ItemId } from './ids.ts';
import type { Operation } from './inventory.ts';
import { buildMergeOperation, documentOutcome, planMerge, type Decisions, type MergePlan, type MergeResolution } from './merge.ts';
import type { DocumentChange, ScanEvidence, ScanFieldEvidence } from './provenance.ts';
import { createInitialRevision, createNextRevision, type Revision } from './revision.ts';

export function createWorld(seed = 'w') {
  const ids = sequentialIdGenerator(seed);
  let clock = Date.UTC(2026, 11, 4, 8, 0, 0);
  const now = () => new Date((clock += 1000)).toISOString();
  const stamp = () => ({ revisionId: ids.revision(), operationId: ids.operation(), createdAt: now() });
  const workspaceId = ids.workspace();
  const revisions: Revision[] = [createInitialRevision(workspaceId, stamp())];
  const checkouts = new Map<DocumentId, DocumentCheckout>();
  const submissions = new Map<DocumentId, DocumentSubmission>();
  const batches: ReviewBatch[] = [];
  const resolutions: MergeResolution[] = [];
  let archived = false;

  const head = () => revisions[revisions.length - 1]!;
  const commit = (op: Operation): Revision => {
    const next = createNextRevision(head(), op, stamp());
    if (!next.ok) throw new Error(`commit failed: ${JSON.stringify(next.error)}`);
    revisions.push(next.value);
    return next.value;
  };
  const newItem = (name: string, quantity: number, extra: { unit?: 'box' | 'kg' | 'unit'; minimum?: number } = {}): ItemId => {
    const id = ids.item();
    commit({ type: 'item.created', item: { id, name, sku: '', unit: extra.unit ?? 'box', minimum: extra.minimum ?? 0 }, initialQuantity: quantity });
    return id;
  };
  const checkout = (itemIds: readonly ItemId[], base: Revision = head(), locale: DocumentLocale = 'en') => {
    const result = createCheckout(
      { workspaceId, base, currentSequence: head().sequence, itemIds, locale },
      { documentId: ids.document(), branchId: ids.branch(), createdAt: now() },
    );
    if (!result.ok) throw new Error(`checkout failed: ${JSON.stringify(result.error)}`);
    checkouts.set(result.value.documentId, result.value);
    return result.value;
  };
  const payload = (c: DocumentCheckout, changes: readonly DocumentChange[], note = '') => ({
    documentId: c.documentId,
    branchId: c.branchId,
    workspaceId: c.workspaceId,
    baseRevisionId: c.baseRevisionId,
    schemaVersion: 1,
    entryMethod: 'manual',
    changes,
    note,
  });
  /**
   * A scanned payload: `values` maps `<itemId>:<withdraw|add>` to the
   * confirmed number; `recognized` overrides what the recognizer saw.
   */
  const scanPayload = (
    c: DocumentCheckout,
    values: Readonly<Record<string, number>>,
    options: { imageSha256?: string; source?: 'camera' | 'upload'; recognized?: Readonly<Record<string, number | null>> } = {},
  ) => {
    const fields: ScanFieldEvidence[] = c.lines.flatMap((l) =>
      (['withdraw', 'add'] as const).map((field) => {
        const key = `${l.itemId}:${field}`;
        const final = values[key] ?? 0;
        const recognized = options.recognized && key in options.recognized ? options.recognized[key]! : final;
        const status = recognized === null ? ('unclear' as const) : recognized === 0 ? ('empty' as const) : ('read' as const);
        return { itemId: l.itemId, field, status, recognized, confidence: recognized === null ? 0 : 0.93, final };
      }),
    );
    const scan: ScanEvidence = {
      imageSha256: options.imageSha256 ?? 'a'.repeat(64),
      capturedAt: now(),
      source: options.source ?? 'camera',
      templateVersion: 1,
      qr: `PL1:${c.documentId}:1:00000000`,
      quality: 'good',
      fields,
      corrected: fields.some((f) => f.final !== f.recognized),
    };
    const changes = fields.filter((f) => f.final > 0).map((f) => ({ kind: f.field, itemId: f.itemId, amount: f.final }));
    return { ...payload(c, changes), entryMethod: 'scan', scan };
  };
  /** Receives a payload exactly as the repository does: idempotent, then status `submitted`. */
  const receive = (documentId: DocumentId, input: unknown) => {
    const c = checkouts.get(documentId);
    if (!c) return { ok: false as const, error: { code: 'document.unknown' as const } };
    const result = receiveSubmission(c, submissions.get(documentId) ?? null, input, now());
    if (result.ok && result.value.status === 'recorded') {
      submissions.set(documentId, result.value.submission);
      checkouts.set(documentId, { ...c, status: 'submitted', updatedAt: now() });
    }
    return result;
  };
  const submit = (c: DocumentCheckout, changes: readonly DocumentChange[], note = '') => {
    const r = receive(c.documentId, payload(c, changes, note));
    if (!r.ok) throw new Error(`submit failed: ${JSON.stringify(r.error)}`);
    return r.value;
  };
  const entries = (documentIds: readonly DocumentId[]) =>
    documentIds.map((id) => ({ checkout: checkouts.get(id)!, submission: submissions.get(id)! }));
  const plan = (documentIds: readonly DocumentId[], decisions: Decisions = {}) =>
    planMerge({ workspaceId, workspaceArchived: archived, current: head(), entries: entries(documentIds), decisions });
  /** Plans, and commits only if the plan is ready. Returns the plan either way. */
  const merge = (documentIds: readonly DocumentId[], decisions: Decisions = {}): { plan: MergePlan; revision: Revision | null } => {
    const planned = plan(documentIds, decisions);
    if (!planned.ok) throw new Error(`plan failed: ${JSON.stringify(planned.error)}`);
    const batchId: BatchId = ids.batch();
    const op = buildMergeOperation(planned.value, batchId);
    if (!op.ok) return { plan: planned.value, revision: null };
    const revision = commit(op.value);
    const at = now();
    for (const source of op.value.sources) {
      checkouts.set(source.documentId, { ...checkouts.get(source.documentId)!, status: documentOutcome(source), mergedRevisionId: revision.id, updatedAt: at });
    }
    batches.push({ id: batchId, workspaceId, status: 'merged', documentIds: [...planned.value.documentIds], createdAt: at, updatedAt: at, revisionId: revision.id });
    resolutions.push({ batchId, workspaceId, decisions, updatedAt: at, confirmedAt: at, revisionId: revision.id });
    return { plan: planned.value, revision };
  };
  const exportAll = (): WorkspaceExport =>
    createExport({ id: workspaceId, name: 'World', createdAt: revisions[0]!.createdAt }, revisions, now(), {
      checkouts: [...checkouts.values()],
      submissions: [...submissions.values()],
      batches,
      resolutions,
    });

  return {
    ids,
    workspaceId,
    revisions,
    checkouts,
    submissions,
    head,
    commit,
    newItem,
    checkout,
    payload,
    scanPayload,
    receive,
    submit,
    plan,
    merge,
    exportAll,
    archive: () => {
      archived = true;
    },
    quantity: (itemId: ItemId) => head().state.items[itemId]?.quantity,
  };
}

export type World = ReturnType<typeof createWorld>;
