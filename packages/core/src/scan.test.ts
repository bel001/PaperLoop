// Scanned submissions (Phase 05): evidence validation, duplicates that ignore
// the entry method, provenance in merge revisions, and strict import.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { contentKey, fingerprintOf, isSubmissionIntact, parseSubmission, payloadKey } from './documents.ts';
import { parseWorkspaceExport } from './exchange.ts';
import { changeKey } from './merge.ts';
import type { MergeAppliedOperation } from './provenance.ts';
import { createWorld } from './test-world.ts';

const code = (r: { ok: boolean; error?: { code: string } }) => (r.ok ? 'ok' : r.error!.code);

test('reference scenario through scans: 7 and 6 of 10, resolved 6 + 4, evidence kept, rescans refused', () => {
  const w = createWorld('scan');
  const boxes = w.newItem('Food boxes', 10);
  const base = w.head();
  const a = w.checkout([boxes]);
  const b = w.checkout([boxes], base, 'es');

  const scanA = w.scanPayload(a, { [`${boxes}:withdraw`]: 7 }, { imageSha256: '1'.repeat(64) });
  const scanB = w.scanPayload(b, { [`${boxes}:withdraw`]: 6 }, { imageSha256: '2'.repeat(64), source: 'upload' });
  const ra = w.receive(a.documentId, scanA);
  const rb = w.receive(b.documentId, scanB);
  assert.ok(ra.ok && ra.value.status === 'recorded');
  assert.ok(rb.ok && rb.value.status === 'recorded');
  assert.equal(ra.value.submission.entryMethod, 'scan');
  assert.deepEqual(ra.value.submission.changes, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);

  // Combined shortage of 3; nothing is written until a person decides.
  const docs = [a.documentId, b.documentId];
  const review = w.plan(docs);
  assert.ok(review.ok);
  assert.equal(review.value.conflicts[0]?.code, 'stock.combinedInsufficient');
  assert.equal(w.merge(docs).revision, null);
  assert.equal(w.quantity(boxes), 10);

  const { revision } = w.merge(docs, {
    [changeKey(a.documentId, 0)]: { action: 'allocate', amount: 6, reason: 'Shortage' },
    [changeKey(b.documentId, 0)]: { action: 'allocate', amount: 4, reason: 'Shortage' },
  });
  assert.ok(revision);
  assert.equal(w.quantity(boxes), 0);
  assert.equal(revision.parentId, base.id);
  const op = revision.operation as MergeAppliedOperation;
  const byDoc = Object.fromEntries(op.sources.map((s) => [s.documentId, s]));
  assert.equal(byDoc[a.documentId]?.entryMethod, 'scan');
  assert.deepEqual(byDoc[a.documentId]?.scan, scanA.scan);
  assert.deepEqual(byDoc[b.documentId]?.scan, scanB.scan);
  assert.deepEqual(byDoc[a.documentId]?.changes, [{ kind: 'withdraw', itemId: boxes, amount: 7 }]);

  // Rescanning either page (new photo, same marks) is a duplicate; nothing changes.
  const count = w.revisions.length;
  for (const [doc, value, sha] of [[a, 7, '3'], [b, 6, '4']] as const) {
    const again = w.receive(doc.documentId, w.scanPayload(doc, { [`${boxes}:withdraw`]: value }, { imageSha256: sha.repeat(64) }));
    assert.ok(again.ok && again.value.status === 'duplicate');
  }
  // A rescan that reads differently is refused, never applied.
  assert.equal(code(w.receive(a.documentId, w.scanPayload(a, { [`${boxes}:withdraw`]: 8 }))), 'submission.payloadMismatch');
  assert.equal(w.revisions.length, count);

  const parsed = parseWorkspaceExport(JSON.parse(JSON.stringify(w.exportAll())));
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.error));
});

test('duplicates ignore the entry method in both directions', () => {
  const w = createWorld('dup');
  const boxes = w.newItem('Boxes', 10);
  const typed = w.checkout([boxes]);
  w.submit(typed, [{ kind: 'withdraw', itemId: boxes, amount: 2 }]);
  const scanned = w.receive(typed.documentId, w.scanPayload(typed, { [`${boxes}:withdraw`]: 2 }));
  assert.ok(scanned.ok && scanned.value.status === 'duplicate');
  assert.equal(scanned.value.submission.entryMethod, 'manual');

  const scannedFirst = w.checkout([boxes]);
  assert.ok(w.receive(scannedFirst.documentId, w.scanPayload(scannedFirst, { [`${boxes}:add`]: 5 })).ok);
  const typedAfter = w.receive(scannedFirst.documentId, w.payload(scannedFirst, [{ kind: 'add', itemId: boxes, amount: 5 }]));
  assert.ok(typedAfter.ok && typedAfter.value.status === 'duplicate');
  assert.equal(typedAfter.value.submission.entryMethod, 'scan');
});

test('scan evidence must be well formed and agree with the submitted changes', () => {
  const w = createWorld('ev');
  const boxes = w.newItem('Boxes', 10);
  const rice = w.newItem('Rice', 4, { unit: 'kg' });
  const c = w.checkout([boxes, rice]);
  const good = w.scanPayload(c, { [`${boxes}:withdraw`]: 3, [`${rice}:add`]: 2 });
  assert.equal(code(parseSubmission(c, good)), 'ok');

  const withScan = (scan: unknown) => ({ ...good, scan });
  const fields = good.scan.fields;
  const cases: [unknown, string][] = [
    [{ ...good, scan: undefined }, 'scan.evidence'],
    [withScan({ ...good.scan, imageSha256: 'xyz' }), 'scan.evidence'],
    [withScan({ ...good.scan, quality: 'great' }), 'scan.evidence'],
    [withScan({ ...good.scan, corrected: true }), 'scan.evidence'],
    [withScan({ ...good.scan, extra: 1 }), 'scan.evidence'],
    [withScan({ ...good.scan, fields: fields.map((f, i) => (i === 0 ? { ...f, confidence: 0.123 } : f)) }), 'scan.evidence'],
    [withScan({ ...good.scan, fields: fields.map((f, i) => (i === 0 ? { ...f, status: 'unclear' } : f)) }), 'scan.evidence'],
    // Evidence that disagrees with the changes, or describes other lines.
    [withScan({ ...good.scan, fields: fields.map((f, i) => (i === 0 ? { ...f, final: 4, recognized: 4 } : f)) }), 'scan.mismatch'],
    [withScan({ ...good.scan, fields: fields.slice(1) }), 'scan.mismatch'],
    [withScan({ ...good.scan, fields: [...fields].reverse() }), 'scan.mismatch'],
    [{ ...good, changes: [...good.changes, { kind: 'set', itemId: boxes, field: 'minimum', value: 1 }] }, 'scan.mismatch'],
    // Manual payloads never carry evidence.
    [{ ...good, entryMethod: 'manual' }, 'submission.shape'],
    [{ ...good, entryMethod: 'ocr' }, 'submission.shape'],
  ];
  for (const [input, expected] of cases) assert.equal(code(parseSubmission(c, input)), expected, JSON.stringify(input).slice(0, 120));
});

test('a person correcting an unclear field is recorded as a correction', () => {
  const w = createWorld('fix');
  const boxes = w.newItem('Boxes', 10);
  const c = w.checkout([boxes]);
  const input = w.scanPayload(c, { [`${boxes}:withdraw`]: 7 }, { recognized: { [`${boxes}:withdraw`]: null } });
  assert.equal(input.scan.corrected, true);
  const r = w.receive(c.documentId, input);
  assert.ok(r.ok && r.value.status === 'recorded');
  const field = r.value.submission.scan?.fields[0];
  assert.deepEqual([field?.status, field?.recognized, field?.final], ['unclear', null, 7]);
  assert.ok(isSubmissionIntact(c, r.value.submission));
});

test('manual payloads keep their Phase 04 canonical text and fingerprint', () => {
  const w = createWorld('compat');
  const boxes = w.newItem('Boxes', 10);
  const c = w.checkout([boxes]);
  const parsed = parseSubmission(c, w.payload(c, [{ kind: 'withdraw', itemId: boxes, amount: 1 }]));
  assert.ok(parsed.ok);
  assert.ok(!('scan' in parsed.value));
  assert.equal(
    payloadKey(parsed.value),
    JSON.stringify({
      baseRevisionId: c.baseRevisionId,
      branchId: c.branchId,
      changes: [{ amount: 1, itemId: boxes, kind: 'withdraw' }],
      documentId: c.documentId,
      entryMethod: 'manual',
      note: '',
      schemaVersion: 1,
      workspaceId: c.workspaceId,
    }),
  );
  assert.match(fingerprintOf(parsed.value), /^[0-9a-f]{16}$/);
  const scanned = parseSubmission(c, w.scanPayload(c, { [`${boxes}:withdraw`]: 1 }));
  assert.ok(scanned.ok);
  assert.equal(contentKey(scanned.value), contentKey(parsed.value));
  assert.notEqual(payloadKey(scanned.value), payloadKey(parsed.value));
});

test('import refuses tampered scan evidence in a merge source or a submission', () => {
  const w = createWorld('imp');
  const boxes = w.newItem('Boxes', 10);
  const c = w.checkout([boxes]);
  assert.ok(w.receive(c.documentId, w.scanPayload(c, { [`${boxes}:withdraw`]: 2 })).ok);
  assert.ok(w.merge([c.documentId]).revision);
  const clean = JSON.parse(JSON.stringify(w.exportAll()));
  assert.ok(parseWorkspaceExport(clean).ok);

  const source = structuredClone(clean);
  source.revisions.at(-1).operation.sources[0].scan.imageSha256 = 'b'.repeat(64);
  const r1 = parseWorkspaceExport(source);
  assert.ok(!r1.ok);

  const stored = structuredClone(clean);
  stored.documents.submissions[0].scan.quality = 'poor';
  const r2 = parseWorkspaceExport(stored);
  assert.ok(!r2.ok);

  const dropped = structuredClone(clean);
  delete dropped.revisions.at(-1).operation.sources[0].scan;
  assert.ok(!parseWorkspaceExport(dropped).ok);
});
