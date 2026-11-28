import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fc from 'fast-check';
import { PDFDocument } from 'pdf-lib';
import type { BranchId, CheckoutLine, DocumentCheckout, DocumentId, ItemId, RevisionId, WorkspaceId } from '@paperloop/core';
import { changesFromValues, FAINT, FILLED, readField, readMarks, readRow } from './marks.ts';
import { encodeQrPayload, fnv1a32, parseQrPayload, qrCheck, qrMatches } from './qr-payload.ts';
import { renderDocumentPdf, type PrintableDocument } from './pdf.ts';
import {
  BUBBLE_RADIUS,
  bubbleId,
  bubbles,
  FIDUCIAL_SIZE,
  FIDUCIALS,
  MAX_PRINTABLE_ITEMS,
  PAGE,
  pageTemplate,
  QR_BOX,
  QR_QUIET_MODULES,
  TEMPLATE_VERSION,
} from './template.ts';
import { qrMatrix } from './qr-matrix.ts';

const SEED = 20261205;

const line = (n: number, name = `Item ${n}`): CheckoutLine => ({
  itemId: `itm_line-${String(n).padStart(6, '0')}` as ItemId,
  name,
  sku: `SKU-${n}`,
  unit: 'box',
  quantity: 10,
  minimum: 2,
});

function checkout(lines: CheckoutLine[], locale: 'en' | 'es' = 'en'): DocumentCheckout {
  return {
    documentId: 'doc_0b9a4c1e-7d2f-4a51-9c3e-5f6a7b8c9d0e' as DocumentId,
    branchId: 'br_1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f' as BranchId,
    workspaceId: 'ws_2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a' as WorkspaceId,
    baseRevisionId: 'rev_3e4f5a6b-7c8d-4e9f-0a1b-2c3d4e5f6a7b' as RevisionId,
    baseSequence: 1,
    schemaVersion: 1,
    locale,
    createdAt: '2026-12-05T10:00:00.000Z',
    updatedAt: '2026-12-05T10:00:00.000Z',
    status: 'open',
    lines,
    mergedRevisionId: null,
  };
}

describe('template v1', () => {
  it('keeps every bubble on the page, clear of the fiducials and the QR quiet zone', () => {
    const all = bubbles(MAX_PRINTABLE_ITEMS);
    assert.equal(all.length, MAX_PRINTABLE_ITEMS * 2 * 3 * 10);
    assert.equal(new Set(all.map((b) => b.id)).size, all.length);
    const quiet = (QR_BOX.size / 33) * QR_QUIET_MODULES;
    for (const b of all) {
      assert.ok(b.center.x - BUBBLE_RADIUS > 0 && b.center.x + BUBBLE_RADIUS < PAGE.width);
      assert.ok(b.center.y - BUBBLE_RADIUS > QR_BOX.y + QR_BOX.size + quiet);
      for (const f of FIDUCIALS) {
        const dx = Math.max(Math.abs(b.center.x - f.x) - FIDUCIAL_SIZE / 2, 0);
        const dy = Math.max(Math.abs(b.center.y - f.y) - FIDUCIAL_SIZE / 2, 0);
        assert.ok(Math.hypot(dx, dy) > BUBBLE_RADIUS + 3, b.id);
      }
    }
  });

  it('separates neighbouring bubbles by more than their diameter', () => {
    const all = bubbles(2);
    for (const a of all) {
      for (const b of all) {
        if (a === b) continue;
        assert.ok(Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) >= 2 * BUBBLE_RADIUS + 1, `${a.id} ${b.id}`);
      }
    }
  });

  it('derives the layout from the line count only', () => {
    assert.deepEqual(pageTemplate(3), pageTemplate(3));
    assert.equal(pageTemplate(3).samples.length, 180);
    assert.equal(pageTemplate(3).version, TEMPLATE_VERSION);
    assert.throws(() => bubbles(0));
    assert.throws(() => bubbles(MAX_PRINTABLE_ITEMS + 1));
  });
});

describe('QR payload', () => {
  const doc = checkout([line(1)]);

  it('has the documented format and fits a small QR symbol', () => {
    const text = encodeQrPayload(doc);
    assert.match(text, /^PL1:doc_[A-Za-z0-9-]+:1:[0-9a-f]{8}$/);
    assert.equal(text, `PL1:${doc.documentId}:1:${qrCheck(doc, 1)}`);
    // Version 4 (33 modules) for UUID-based IDs: modules close to 1 mm in a 32 mm box.
    assert.equal(qrMatrix(text).length, 33);
  });

  it('refuses malformed, foreign, and other-version codes', () => {
    assert.deepEqual(parseQrPayload('hello'), { ok: false, error: 'qr.format' });
    assert.deepEqual(parseQrPayload('PL1:doc_x:1:00000000'), { ok: false, error: 'qr.format' });
    assert.deepEqual(parseQrPayload(`PL1:${doc.documentId}:2:${qrCheck(doc, 2)}`), { ok: false, error: 'qr.template' });
    assert.deepEqual(parseQrPayload(`PL2:${doc.documentId}:1:${qrCheck(doc, 1)}`), { ok: false, error: 'qr.format' });
  });

  it('uses the standard FNV-1a 32-bit hash', () => {
    assert.equal(fnv1a32(''), '811c9dc5');
    assert.equal(fnv1a32('a'), 'e40c292c');
  });

  it('P20: encoding round-trips, and changing any identity field breaks the check', () => {
    const id = fc.stringMatching(/^[A-Za-z0-9-]{6,40}$/);
    fc.assert(
      fc.property(id, id, id, id, fc.integer({ min: 0, max: 3 }), id, (d, b, w, r, field, other) => {
        const identity = {
          documentId: `doc_${d}` as DocumentId,
          branchId: `br_${b}` as BranchId,
          workspaceId: `ws_${w}` as WorkspaceId,
          baseRevisionId: `rev_${r}` as RevisionId,
        };
        const parsed = parseQrPayload(encodeQrPayload(identity));
        assert.ok(parsed.ok);
        assert.equal(parsed.value.documentId, identity.documentId);
        assert.ok(qrMatches(parsed.value, identity));
        const keys = ['documentId', 'branchId', 'workspaceId', 'baseRevisionId'] as const;
        const key = keys[field]!;
        const prefix = identity[key].slice(0, identity[key].indexOf('_') + 1);
        const changed = { ...identity, [key]: `${prefix}${other}` };
        fc.pre(changed[key] !== identity[key]);
        // A different document fails on the ID; any other field fails on the check.
        assert.equal(qrMatches(parsed.value, changed), false);
      }),
      { seed: SEED, numRuns: 300 },
    );
  });
});

describe('mark interpretation', () => {
  const blank = Array.from({ length: 10 }, () => 0.02);
  const with_ = (digit: number, f = 0.9, base = blank) => base.map((v, d) => (d === digit ? f : v));

  it('reads one filled bubble per row', () => {
    assert.deepEqual(readRow(10, with_(7)).digit, 7);
    assert.equal(readRow(10, with_(7)).status, 'digit');
    assert.equal(readRow(10, blank).status, 'empty');
  });

  it('treats two filled bubbles or a faint one as unclear', () => {
    assert.equal(readRow(1, with_(3, 0.9, with_(7))).status, 'unclear');
    assert.equal(readRow(1, with_(3, (FAINT + FILLED) / 2, with_(7))).status, 'unclear');
    assert.equal(readRow(1, with_(3, (FAINT + FILLED) / 2)).status, 'unclear');
    assert.equal(readRow(1, with_(3, FAINT - 0.01)).status, 'empty');
    assert.equal(readRow(1, with_(3, FILLED)).status, 'digit');
  });

  it('counts empty rows as 0 when another row of the field is filled', () => {
    const fractions = new Map<string, number>();
    fractions.set(bubbleId(0, 'withdraw', 1, 7), 0.8);
    const lines = [line(1)];
    const [withdraw, add] = readMarks(lines, fractions);
    assert.equal(withdraw!.status, 'read');
    assert.equal(withdraw!.value, 7);
    assert.ok(withdraw!.confidence > 0.5);
    assert.equal(add!.status, 'empty');
    assert.equal(add!.value, 0);

    fractions.set(bubbleId(0, 'add', 100, 1), 0.8);
    fractions.set(bubbleId(0, 'add', 10, 0), 0.8);
    fractions.set(bubbleId(0, 'add', 1, 5), 0.8);
    assert.equal(readMarks(lines, fractions)[1]!.value, 105);
  });

  it('marks a whole field unclear when one of its rows is', () => {
    const fractions = new Map<string, number>([
      [bubbleId(0, 'withdraw', 10, 4), 0.9],
      [bubbleId(0, 'withdraw', 1, 2), 0.3],
    ]);
    const reading = readField(0, line(1).itemId, 'withdraw', (id) => fractions.get(id) ?? 0);
    assert.equal(reading.status, 'unclear');
    assert.equal(reading.value, null);
    assert.equal(reading.confidence, 0);
  });

  it('turns confirmed values into submission changes, skipping zeros', () => {
    const a = line(1).itemId;
    const b = line(2).itemId;
    assert.deepEqual(
      changesFromValues([
        { itemId: a, field: 'withdraw', value: 7 },
        { itemId: a, field: 'add', value: 0 },
        { itemId: b, field: 'add', value: 3 },
      ]),
      [
        { kind: 'withdraw', itemId: a, amount: 7 },
        { kind: 'add', itemId: b, amount: 3 },
      ],
    );
  });
});

describe('PDF rendering', () => {
  const labels: PrintableDocument['labels'] = {
    title: 'Inventory document',
    workspace: 'Workspace',
    document: 'Document',
    baseRevision: 'Base revision',
    created: 'Created',
    instructions: ['Fill one circle per row.', 'Leave a field blank for no change.'],
    fields: { withdraw: 'Withdraw', add: 'Received' },
    footer: 'PaperLoop',
  };
  const view = (doc: DocumentCheckout): PrintableDocument => ({
    checkout: doc,
    labels,
    workspaceName: 'Food bank',
    baseRevisionText: '#1',
    createdText: '5 Dec 2026',
    lines: doc.lines.map((l) => ({ name: l.name, details: `${l.sku} · ${l.quantity}` })),
  });

  it('produces a deterministic one-page A4 PDF', async () => {
    const doc = checkout([line(1, 'Cajas de comida ñandú'), line(2, 'Emoji 📦 name')], 'es');
    const a = await renderDocumentPdf(view(doc));
    const b = await renderDocumentPdf(view(doc));
    assert.ok(a.ok && b.ok);
    assert.equal(Buffer.from(a.value.subarray(0, 5)).toString('latin1'), '%PDF-');
    assert.deepEqual(a.value, b.value);
    const loaded = await PDFDocument.load(a.value);
    assert.equal(loaded.getPageCount(), 1);
    const { width, height } = loaded.getPage(0).getSize();
    assert.ok(Math.abs(width - 595.28) < 0.01 && Math.abs(height - 841.89) < 0.01, `${width}×${height}`);
    assert.match(loaded.getTitle() ?? '', /doc_0b9a4c1e/);
    assert.equal(loaded.getCreationDate()?.toISOString(), '2026-12-05T10:00:00.000Z');
  });

  it('refuses more lines than fit on one page', async () => {
    const doc = checkout(Array.from({ length: MAX_PRINTABLE_ITEMS + 1 }, (_, i) => line(i + 1)));
    assert.deepEqual(await renderDocumentPdf(view(doc)), { ok: false, error: 'pdf.tooManyItems' });
    const short = { ...view(checkout([line(1)])), lines: [] };
    assert.deepEqual(await renderDocumentPdf(short), { ok: false, error: 'pdf.linesMismatch' });
  });
});
