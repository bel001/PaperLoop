import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalJson, deepEqual } from './canonical.ts';
import { fingerprintOf, parseSubmission, payloadKey, receiveSubmission } from './documents.ts';
import { parseWorkspaceExport, remapExport } from './exchange.ts';
import { sequentialIdGenerator, type DocumentId } from './ids.ts';
import { changeKey, fieldKey, type MergePlan } from './merge.ts';
import type { MergeAppliedOperation } from './provenance.ts';
import { createWorld } from './test-world.ts';

const ready = (plan: MergePlan) => plan.ready;
const codes = (plan: MergePlan) => plan.conflicts.map((c) => c.code);
const issueCodes = (plan: MergePlan) => plan.issues.map((i) => i.code);

test('reference scenario: 10 boxes, documents A (7) and B (6) from the same base, resolved 6 + 4', () => {
  const w = createWorld('ref');
  // 1. A workspace with 10 food boxes.
  const boxes = w.newItem('Food boxes', 10);
  const base = w.head();
  // 2. Two independent checkouts from the same base revision.
  const a = w.checkout([boxes]);
  const b = w.checkout([boxes]);
  assert.notEqual(a.documentId, b.documentId);
  assert.notEqual(a.branchId, b.branchId);
  assert.equal(a.baseRevisionId, base.id);
  assert.equal(b.baseRevisionId, base.id);
  // 3–4. Withdrawal requests of 7 and 6.
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);
  w.submit(b, [{ kind: 'withdraw', itemId: boxes, amount: 6 }]);
  const docs = [a.documentId, b.documentId];

  // 5–6. Same batch: a shortage of 3 is detected.
  const review = w.plan(docs);
  assert.ok(review.ok);
  assert.equal(ready(review.value), false);
  const conflict = review.value.conflicts[0];
  assert.equal(conflict?.code, 'stock.combinedInsufficient');
  assert.ok(conflict && 'shortage' in conflict);
  assert.equal(conflict.available, 10);
  assert.equal(conflict.requested, 13);
  assert.equal(conflict.shortage, 3);
  // 7. Committed inventory is unchanged.
  const revisionsBefore = w.revisions.length;
  assert.equal(w.merge(docs).revision, null);
  assert.equal(w.quantity(boxes), 10);
  assert.equal(w.revisions.length, revisionsBefore);

  // 8. The invalid allocation 7 + 6 is rejected and nothing is written.
  const invalid = w.merge(docs, {
    [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 7 },
    [changeKey(b.documentId, 0)]: { action: 'allocate', amount: 6 },
  });
  assert.equal(invalid.revision, null);
  assert.deepEqual(issueCodes(invalid.plan), ['resolution.insufficientStock']);
  assert.equal(w.quantity(boxes), 10);

  // 9–11. The explicit allocation 6 + 4 is valid and creates one new revision.
  const decisions = {
    [changeKey(a.documentId, 0)]: { action: 'allocate' as const, amount: 6, reason: 'Shortage: 6 of 7' },
    [changeKey(b.documentId, 0)]: { action: 'allocate' as const, amount: 4, reason: 'Shortage: 4 of 6' },
  };
  const { plan, revision } = w.merge(docs, decisions);
  assert.equal(plan.ready, true);
  assert.ok(revision);
  assert.equal(w.revisions.length, revisionsBefore + 1);
  assert.equal(revision.parentId, base.id);
  // 12. Zero boxes remain.
  assert.equal(w.quantity(boxes), 0);

  // 13–14. Original requests, allocations, document IDs, and branches are kept.
  const op = revision.operation as MergeAppliedOperation;
  assert.equal(op.type, 'merge.applied');
  const byDoc = Object.fromEntries(op.sources.map((s) => [s.documentId, s]));
  assert.deepEqual(byDoc[a.documentId]?.changes, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);
  assert.deepEqual(byDoc[b.documentId]?.changes, [{ kind: 'withdraw', itemId: boxes, amount: 6 }]);
  assert.deepEqual(byDoc[a.documentId]?.outcomes, [{ status: 'applied', amount: 6, reason: 'Shortage: 6 of 7' }]);
  assert.deepEqual(byDoc[b.documentId]?.outcomes, [{ status: 'applied', amount: 4, reason: 'Shortage: 4 of 6' }]);
  assert.equal(byDoc[a.documentId]?.branchId, a.branchId);
  assert.equal(byDoc[b.documentId]?.branchId, b.branchId);
  assert.equal(byDoc[a.documentId]?.baseRevisionId, base.id);
  assert.deepEqual(op.effects, [{ itemId: boxes, withdrawn: 10, added: 0, set: {} }]);

  // 15. Neither document can be applied again.
  assert.equal(w.checkouts.get(a.documentId)?.status, 'merged');
  assert.equal(w.checkouts.get(b.documentId)?.status, 'merged');
  const again = w.plan(docs, decisions);
  assert.deepEqual(again.ok ? 'ok' : again.error.code, 'document.notPending');
  const resent = w.receive(a.documentId, w.payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]));
  assert.ok(resent.ok && resent.value.status === 'duplicate');
  assert.equal(w.revisions.length, revisionsBefore + 1);

  // The whole history, documents included, survives export and strict import.
  const parsed = parseWorkspaceExport(JSON.parse(JSON.stringify(w.exportAll())));
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.error));
});

test('a compatible batch merges without decisions; partial fulfillment leaves stock', () => {
  const w = createWorld('compat');
  const boxes = w.newItem('Boxes', 10);
  const rice = w.newItem('Rice', 20, { unit: 'kg' });
  const a = w.checkout([boxes, rice]);
  const b = w.checkout([boxes]);
  w.submit(a, [
    { kind: 'withdraw', itemId: boxes, amount: 3 },
    { kind: 'add', itemId: rice, amount: 5 },
    { kind: 'set', itemId: rice, field: 'minimum', value: 4 },
  ]);
  w.submit(b, [{ kind: 'withdraw', itemId: boxes, amount: 4 }]);
  const compatible = w.merge([a.documentId, b.documentId]);
  assert.deepEqual(codes(compatible.plan), []);
  assert.ok(compatible.revision);
  assert.equal(w.quantity(boxes), 3);
  assert.equal(w.quantity(rice), 25);
  assert.equal(w.head().state.items[rice]?.minimum, 4);

  // Partial fulfillment: 2 of 3 requested, stock remains, no need to allocate everything.
  const c = w.checkout([boxes]);
  w.submit(c, [{ kind: 'withdraw', itemId: boxes, amount: 3 }]);
  const partial = w.merge([c.documentId], { [changeKey(c.documentId, 0)]: { action: 'allocate', amount: 2 } });
  assert.ok(partial.revision);
  assert.equal(w.quantity(boxes), 1);
});

test('digital changes after checkout: current stock is used, and one document alone can be short', () => {
  const w = createWorld('digital');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  w.commit({ type: 'stock.adjusted', itemId: boxes, direction: 'remove', amount: 6, reason: 'issued', note: '' });
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);
  const review = w.plan([a.documentId]);
  assert.ok(review.ok);
  const conflict = review.value.conflicts[0];
  assert.equal(conflict?.code, 'stock.insufficientCurrent');
  assert.ok(conflict && 'requests' in conflict);
  assert.equal(conflict.available, 4);
  assert.equal(conflict.requests[0]?.baseQuantity, 10);
  const merged = w.merge([a.documentId], { [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 4 } });
  assert.ok(merged.revision);
  assert.equal(w.quantity(boxes), 0);
});

test('additions in the same batch never cover withdrawals (conservative policy)', () => {
  const w = createWorld('adds');
  const boxes = w.newItem('Boxes', 2);
  const a = w.checkout([boxes]);
  const b = w.checkout([boxes]);
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 5 }]);
  w.submit(b, [{ kind: 'add', itemId: boxes, amount: 10 }]);
  const review = w.plan([a.documentId, b.documentId]);
  assert.ok(review.ok);
  assert.deepEqual(codes(review.value), ['stock.insufficientCurrent']);
  const merged = w.merge([a.documentId, b.documentId], { [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 2 } });
  assert.ok(merged.revision);
  assert.equal(w.quantity(boxes), 10);
});

test('field edits: paper only is accepted; digital and paper disagreeing, or two papers disagreeing, need a choice', () => {
  const w = createWorld('fields');
  const rice = w.newItem('Rice', 5, { unit: 'kg' });
  const a = w.checkout([rice]);
  const b = w.checkout([rice]);
  const c = w.checkout([rice]);
  w.commit({ type: 'item.updated', itemId: rice, changes: { name: 'Rice (long grain)' } });
  w.submit(a, [{ kind: 'set', itemId: rice, field: 'name', value: 'Brown rice' }]);
  w.submit(b, [{ kind: 'set', itemId: rice, field: 'name', value: 'Rice (long grain)' }]);
  w.submit(c, [{ kind: 'set', itemId: rice, field: 'minimum', value: 2 }]);
  const docs = [a.documentId, b.documentId, c.documentId];
  const review = w.plan(docs);
  assert.ok(review.ok);
  assert.deepEqual(codes(review.value), ['field.divergent']);
  assert.deepEqual(review.value.unresolved, [fieldKey(rice, 'name')]);
  const byKey = Object.fromEntries(review.value.changes.map((ch) => [ch.key, ch.outcome]));
  // B already matches the digital value: a no-op, never a conflict.
  assert.deepEqual(byKey[changeKey(b.documentId, 0)], { status: 'unchanged' });
  // C changes another field nobody else touched: accepted.
  assert.deepEqual(byKey[changeKey(c.documentId, 0)], { status: 'applied', value: 2 });

  const invalidChoice = w.merge(docs, { [fieldKey(rice, 'name')]: { action: 'choose', source: c.documentId } });
  assert.deepEqual(issueCodes(invalidChoice.plan), ['resolution.invalidChoice']);
  const keep = w.merge(docs, { [fieldKey(rice, 'name')]: { action: 'choose', source: 'current' } });
  assert.ok(keep.revision);
  assert.equal(w.head().state.items[rice]?.name, 'Rice (long grain)');
  assert.equal(w.head().state.items[rice]?.minimum, 2);

  // Two papers proposing different values with no digital change.
  const d = w.checkout([rice]);
  const e = w.checkout([rice]);
  w.submit(d, [{ kind: 'set', itemId: rice, field: 'name', value: 'Rice A' }]);
  w.submit(e, [{ kind: 'set', itemId: rice, field: 'name', value: 'Rice B' }]);
  const pick = w.merge([d.documentId, e.documentId], { [fieldKey(rice, 'name')]: { action: 'choose', source: e.documentId } });
  assert.ok(pick.revision);
  assert.equal(w.head().state.items[rice]?.name, 'Rice B');
  const outcomes = (pick.revision.operation as MergeAppliedOperation).sources.map((s) => s.outcomes[0]?.status);
  assert.deepEqual(outcomes.sort(), ['applied', 'superseded']);
});

test('archived items and archived workspaces block merging; only rejection resolves an archived item', () => {
  const w = createWorld('archived');
  const boxes = w.newItem('Boxes', 5);
  const a = w.checkout([boxes]);
  w.commit({ type: 'item.archived', itemId: boxes });
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 1 }]);
  const review = w.plan([a.documentId]);
  assert.ok(review.ok);
  assert.deepEqual(codes(review.value), ['item.archived']);
  const accept = w.merge([a.documentId], { [changeKey(a.documentId, 0)]: { action: 'accept' } });
  assert.deepEqual(issueCodes(accept.plan), ['resolution.invalidAction']);
  const noReason = w.merge([a.documentId], { [changeKey(a.documentId, 0)]: { action: 'reject', reason: '  ' } });
  assert.deepEqual(issueCodes(noReason.plan), ['resolution.reasonRequired']);
  const rejected = w.merge([a.documentId], { [changeKey(a.documentId, 0)]: { action: 'reject', reason: 'Item retired' } });
  assert.ok(rejected.revision);
  assert.equal(w.checkouts.get(a.documentId)?.status, 'rejected');
  assert.equal(w.head().state.items[boxes]?.quantity, 5);

  const w2 = createWorld('archived-ws');
  const item = w2.newItem('Boxes', 5);
  const b = w2.checkout([item]);
  w2.submit(b, [{ kind: 'withdraw', itemId: item, amount: 1 }]);
  w2.archive();
  const blocked = w2.plan([b.documentId]);
  assert.equal(!blocked.ok && blocked.error.code, 'workspace.archived');
});

test('invalid manual resolutions are reported and never applied', () => {
  const w = createWorld('invalid');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  const b = w.checkout([boxes]);
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);
  w.submit(b, [{ kind: 'withdraw', itemId: boxes, amount: 6 }]);
  const docs = [a.documentId, b.documentId];
  const ka = changeKey(a.documentId, 0);
  const kb = changeKey(b.documentId, 0);
  const cases: [Record<string, unknown>, string][] = [
    [{ [ka]: { action: 'allocate', amount: -1 }, [kb]: { action: 'allocate', amount: 1 } }, 'resolution.amountInvalid'],
    [{ [ka]: { action: 'allocate', amount: 2.5 }, [kb]: { action: 'allocate', amount: 1 } }, 'resolution.amountInvalid'],
    [{ [ka]: { action: 'allocate', amount: 8 }, [kb]: { action: 'allocate', amount: 1 } }, 'resolution.amountExceedsRequest'],
    [{ [ka]: { action: 'allocate', amount: 0 }, [kb]: { action: 'allocate', amount: 6 } }, 'resolution.reasonRequired'],
    [{ [ka]: { action: 'choose', source: 'current' }, [kb]: { action: 'allocate', amount: 6 } }, 'resolution.invalidAction'],
    [{ [ka]: { action: 'allocate', amount: 4 }, [kb]: { action: 'allocate', amount: 6 }, 'itm_nope-000001/name': { action: 'choose', source: 'current' } }, 'resolution.unknownChange'],
  ];
  for (const [decisions, expected] of cases) {
    const result = w.merge(docs, decisions as never);
    assert.equal(result.revision, null, expected);
    assert.ok(issueCodes(result.plan).includes(expected as never), `${expected}: ${issueCodes(result.plan).join(',')}`);
  }
  // Missing decision for one of the two requests: unresolved, not ready.
  const half = w.merge(docs, { [ka]: { action: 'allocate', amount: 4 } });
  assert.equal(half.revision, null);
  assert.deepEqual(half.plan.unresolved, [kb]);
  // Rejecting with a reason and allocating 0 with a reason both work.
  const ok = w.merge(docs, { [ka]: { action: 'allocate', amount: 0, reason: 'Not urgent' }, [kb]: { action: 'reject', reason: 'Duplicate request' } });
  assert.ok(ok.revision);
  assert.equal(w.quantity(boxes), 10);
  assert.equal(w.checkouts.get(a.documentId)?.status, 'rejected');
});

test('submissions: identity, item scope, fields, quantities, duplicates, and idempotency', () => {
  const w = createWorld('submit');
  const boxes = w.newItem('Boxes', 10);
  const other = w.newItem('Other', 10);
  const a = w.checkout([boxes]);
  const code = (input: unknown) => {
    const r = parseSubmission(a, input);
    return r.ok ? 'ok' : r.error.code;
  };
  const p = (changes: unknown[], extra: Record<string, unknown> = {}) => ({ ...w.payload(a, changes as never), ...extra });
  assert.equal(code(p([{ kind: 'withdraw', itemId: boxes, amount: 1 }])), 'ok');
  assert.equal(code(p([], { branchId: 'br_other-000001' })), 'submission.identityMismatch');
  assert.equal(code(p([], { baseRevisionId: w.revisions[1]!.id })), 'submission.identityMismatch');
  assert.equal(code(p([], { workspaceId: 'ws_other-000001' })), 'submission.identityMismatch');
  assert.equal(code(p([{ kind: 'withdraw', itemId: other, amount: 1 }])), 'submission.itemNotInDocument');
  assert.equal(code(p([{ kind: 'set', itemId: boxes, field: 'unit', value: 'kg' }])), 'submission.unsupportedField');
  assert.equal(code(p([{ kind: 'withdraw', itemId: boxes, amount: 0 }])), 'quantity.zero');
  assert.equal(code(p([{ kind: 'withdraw', itemId: boxes, amount: -3 }])), 'quantity.negative');
  assert.equal(code(p([{ kind: 'withdraw', itemId: boxes, amount: 1.5 }])), 'quantity.notInteger');
  assert.equal(code(p([{ kind: 'add', itemId: boxes, amount: Number.POSITIVE_INFINITY }])), 'quantity.notFinite');
  assert.equal(code(p([{ kind: 'add', itemId: boxes, amount: 2 ** 53 }])), 'quantity.tooLarge');
  assert.equal(code(p([{ kind: 'add', itemId: boxes, amount: '5' }])), 'quantity.notNumber');
  assert.equal(code(p([{ kind: 'set', itemId: boxes, field: 'name', value: '   ' }])), 'name.empty');
  assert.equal(code(p([{ kind: 'withdraw', itemId: boxes, amount: 1 }, { kind: 'withdraw', itemId: boxes, amount: 2 }])), 'submission.duplicateChange');
  assert.equal(code(p([], { extra: 1 })), 'submission.shape');
  assert.equal(code(null), 'submission.shape');

  // Idempotency: same content (any order, extra spaces) is a duplicate, pending or merged.
  const changes = [
    { kind: 'withdraw' as const, itemId: boxes, amount: 2 },
    { kind: 'set' as const, itemId: boxes, field: 'name' as const, value: 'Food boxes' },
  ];
  const first = w.submit(a, changes, 'Shift 1');
  assert.equal(first.status, 'recorded');
  const reordered = w.receive(a.documentId, w.payload(a, [...changes].reverse().map((c) => (c.kind === 'set' ? { ...c, value: ' Food   boxes ' } : c)), ' Shift 1'));
  assert.ok(reordered.ok && reordered.value.status === 'duplicate');
  assert.equal(reordered.value.submission.fingerprint, first.submission.fingerprint);
  const different = w.receive(a.documentId, w.payload(a, [{ kind: 'withdraw', itemId: boxes, amount: 3 }]));
  assert.equal(!different.ok && different.error.code, 'submission.payloadMismatch');
  const revisions = w.revisions.length;
  w.merge([a.documentId]);
  assert.equal(w.revisions.length, revisions + 1);
  const afterMerge = w.receive(a.documentId, w.payload(a, changes, 'Shift 1'));
  assert.ok(afterMerge.ok && afterMerge.value.status === 'duplicate');
  const afterMergeDifferent = w.receive(a.documentId, w.payload(a, [{ kind: 'add', itemId: boxes, amount: 1 }]));
  assert.equal(!afterMergeDifferent.ok && afterMergeDifferent.error.code, 'submission.payloadMismatch');
  assert.equal(w.revisions.length, revisions + 1);
  assert.equal(fingerprintOf(first.submission), first.submission.fingerprint);
  assert.match(first.submission.fingerprint, /^[0-9a-f]{16}$/);
});

test('batch guards: cross-workspace documents, identity mismatch, duplicates, and future bases', () => {
  const w = createWorld('guards');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 1 }]);
  const elsewhere = createWorld('elsewhere');
  const foreignItem = elsewhere.newItem('Boxes', 10);
  const f = elsewhere.checkout([foreignItem]);
  elsewhere.submit(f, [{ kind: 'withdraw', itemId: foreignItem, amount: 1 }]);
  w.checkouts.set(f.documentId, elsewhere.checkouts.get(f.documentId)!);
  w.submissions.set(f.documentId, elsewhere.submissions.get(f.documentId)!);
  const cross = w.plan([a.documentId, f.documentId]);
  assert.equal(!cross.ok && cross.error.code, 'document.crossWorkspace');
  const dup = w.plan([a.documentId, a.documentId]);
  assert.equal(!dup.ok && dup.error.code, 'batch.duplicateDocument');
  const empty = w.plan([]);
  assert.equal(!empty.ok && empty.error.code, 'batch.empty');
  // A checkout cannot be based on a revision of another workspace or a future one.
  assert.throws(() => w.checkout([boxes], elsewhere.head()), /base\.missing/);
  assert.throws(() => w.checkout([boxes], { ...w.head(), sequence: 99 }), /base\.notAncestor/);
  assert.throws(() => w.checkout([]), /checkout\.noItems/);
});

test('history immutability: merging never changes earlier revisions or the inputs', () => {
  const w = createWorld('immutable');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 4 }]);
  const before = canonicalJson(w.revisions);
  const checkoutBefore = canonicalJson(w.checkouts.get(a.documentId));
  w.plan([a.documentId]);
  assert.equal(canonicalJson(w.revisions), before);
  w.merge([a.documentId]);
  assert.equal(canonicalJson(w.revisions.slice(0, -1)), before);
  assert.notEqual(canonicalJson(w.checkouts.get(a.documentId)), checkoutBefore);
  assert.equal(w.checkouts.get(a.documentId)?.lines[0]?.quantity, 10);
});

test('replay rejects a tampered merge: changed effects, inflated outcomes, or a document merged twice', () => {
  const w = createWorld('tamper');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 4 }]);
  w.merge([a.documentId]);
  const good = JSON.parse(JSON.stringify(w.exportAll()));
  assert.ok(parseWorkspaceExport(good).ok);
  const last = good.revisions.length - 1;

  const effects = structuredClone(good);
  effects.revisions[last].operation.effects[0].withdrawn = 3;
  effects.revisions[last].state.items[boxes].quantity = 7;
  assert.equal(parseWorkspaceExport(effects).ok ? 'ok' : (parseWorkspaceExport(effects) as { error: { code: string } }).error.code, 'import.replay');

  const outcome = structuredClone(good);
  outcome.revisions[last].operation.sources[0].outcomes[0].amount = 5;
  outcome.revisions[last].operation.effects[0].withdrawn = 5;
  outcome.revisions[last].state.items[boxes].quantity = 5;
  const outcomeResult = parseWorkspaceExport(outcome);
  assert.equal(outcomeResult.ok ? 'ok' : outcomeResult.error.code, 'import.replay');

  const provenance = structuredClone(good);
  provenance.revisions[last].operation.sources[0].changes[0].amount = 9;
  const provenanceResult = parseWorkspaceExport(provenance);
  assert.equal(provenanceResult.ok ? 'ok' : provenanceResult.error.code, 'import.documents');

  const twice = structuredClone(good);
  const repeat = structuredClone(twice.revisions[last]);
  repeat.id = 'rev_tamper-999999';
  repeat.operationId = 'op_tamper-999999';
  repeat.parentId = twice.revisions[last].id;
  repeat.sequence = last + 1;
  repeat.state.items[boxes].quantity = 2;
  twice.revisions.push(repeat);
  twice.currentRevisionId = repeat.id;
  const twiceResult = parseWorkspaceExport(twice);
  assert.equal(twiceResult.ok ? 'ok' : twiceResult.error.code, 'import.documents');

  const status = structuredClone(good);
  status.documents.checkouts[0].status = 'submitted';
  const statusResult = parseWorkspaceExport(status);
  assert.equal(statusResult.ok ? 'ok' : statusResult.error.code, 'import.documents');
});

test('export v2 round trip and copy remapping keep every relationship and outcome', () => {
  const w = createWorld('remap');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  const b = w.checkout([boxes]);
  const open = w.checkout([boxes], w.head(), 'es');
  w.submit(a, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);
  w.submit(b, [{ kind: 'withdraw', itemId: boxes, amount: 6 }]);
  w.merge([a.documentId, b.documentId], {
    [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 6 },
    [changeKey(b.documentId, 0)]: { action: 'allocate', amount: 4 },
  });
  const pending = w.checkout([boxes]);
  w.submit(pending, [{ kind: 'add', itemId: boxes, amount: 3 }]);
  const exported = JSON.parse(JSON.stringify(w.exportAll()));
  const parsed = parseWorkspaceExport(exported);
  assert.ok(parsed.ok);
  const copy = remapExport(parsed.value, sequentialIdGenerator('copy'), 'Copy');
  const reparsed = parseWorkspaceExport(JSON.parse(JSON.stringify(copy)));
  assert.ok(reparsed.ok, JSON.stringify(!reparsed.ok && reparsed.error));
  const ids = (x: unknown) => JSON.stringify(x).match(/(ws|rev|op|doc|br|bat)_[A-Za-z0-9-]+/g) ?? [];
  const original = new Set(ids(parsed.value));
  assert.ok(ids(copy).every((id) => !original.has(id) || id.startsWith('itm_')), 'no original ID survives');
  assert.deepEqual(
    copy.revisions.map((r) => r.state),
    parsed.value.revisions.map((r) => r.state),
  );
  const statuses = (e: typeof copy) => e.documents.checkouts.map((c) => c.status).sort();
  assert.deepEqual(statuses(copy), statuses(parsed.value));
  assert.ok(copy.documents.checkouts.some((c) => c.locale === 'es' && c.status === 'open'));
  const mergeOf = (e: typeof copy) => e.revisions.find((r) => r.operation.type === 'merge.applied')!.operation as MergeAppliedOperation;
  assert.deepEqual(
    mergeOf(copy).sources.map((s) => s.outcomes).sort((x, y) => canonicalJson(x).localeCompare(canonicalJson(y))),
    mergeOf(parsed.value).sources.map((s) => s.outcomes).sort((x, y) => canonicalJson(x).localeCompare(canonicalJson(y))),
  );
  void open;
  assert.ok(deepEqual(copy.revisions.at(-1)?.state, parsed.value.revisions.at(-1)?.state));
  // Payload keys differ only by identity.
  const sub = copy.documents.submissions[0]!;
  assert.equal(fingerprintOf(sub), sub.fingerprint);
  assert.notEqual(payloadKey(sub), payloadKey(parsed.value.documents.submissions[0]!));
});

test('Phase 03 version 1 exports still import, with no documents', async () => {
  const { readFile } = await import('node:fs/promises');
  const text = await readFile(new URL('./fixtures/phase03-export.json', import.meta.url), 'utf8');
  const parsed = parseWorkspaceExport(JSON.parse(text));
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.error));
  assert.equal(JSON.parse(text).version, 1);
  assert.equal(parsed.value.version, 2);
  assert.deepEqual(parsed.value.documents, { checkouts: [], submissions: [], batches: [], resolutions: [] });
  // A version 1 file cannot contain merges.
  const forged = JSON.parse(text);
  forged.revisions.at(-1).operation = { type: 'merge.applied', batchId: 'bat_x-000001', sources: [], effects: [] };
  assert.equal(parseWorkspaceExport(forged).ok, false);
  void (null as unknown as DocumentId);
});

test('regression: idempotency compares canonical content; a matching or broken fingerprint changes nothing', () => {
  const w = createWorld('canonical');
  const boxes = w.newItem('Boxes', 10);
  const a = w.checkout([boxes]);
  const original = [{ kind: 'withdraw' as const, itemId: boxes, amount: 3 }];
  const different = [{ kind: 'withdraw' as const, itemId: boxes, amount: 4 }];
  const stored = w.submit(a, original, 'Shift 1').submission;
  const checkout = w.checkouts.get(a.documentId)!;
  const parsedDifferent = parseSubmission(checkout, w.payload(a, different, 'Shift 1'));
  assert.ok(parsedDifferent.ok);

  // 1. Different content whose stored fingerprint was forged to match it: still refused.
  const forged = { ...stored, fingerprint: fingerprintOf(parsedDifferent.value) };
  const collision = receiveSubmission(checkout, forged, w.payload(a, different, 'Shift 1'), '2026-12-04T12:00:00.000Z');
  assert.equal(!collision.ok && collision.error.code, 'submission.payloadMismatch');

  // 2. Same content with a corrupted stored fingerprint: still a duplicate, nothing recorded.
  const corrupted = { ...stored, fingerprint: '0000000000000000' };
  const same = receiveSubmission(checkout, corrupted, w.payload(a, original, ' Shift   1 '), '2026-12-04T12:00:00.000Z');
  assert.ok(same.ok && same.value.status === 'duplicate');
  assert.equal(same.value.submission, corrupted, 'the stored submission is returned unchanged');

  // 3. Fingerprints are only used to detect damage on import, where they must match.
  assert.notEqual(fingerprintOf(stored), fingerprintOf(parsedDifferent.value));
});
