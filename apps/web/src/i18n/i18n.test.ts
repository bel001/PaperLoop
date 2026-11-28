import assert from 'node:assert/strict';
import { test } from 'node:test';
import { UNIT_CODES, ADD_REASONS, REMOVE_REASONS } from '@paperloop/core';
import { en } from './en.ts';
import { es } from './es.ts';
import { createFormatters } from './messages.ts';
import type { AppErrorCode } from '../storage/errors.ts';

function leafPaths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => leafPaths(v, prefix ? `${prefix}.${k}` : k));
}
const leaf = (dict: unknown, path: string) => path.split('.').reduce<unknown>((n, k) => (n as Record<string, unknown>)[k], dict);

test('Spanish has exactly the English keys, no empty strings, and matching placeholders', () => {
  assert.deepEqual(leafPaths(es), leafPaths(en));
  for (const path of leafPaths(en)) {
    const a = String(leaf(en, path));
    const b = String(leaf(es, path));
    assert.ok(a.trim() && b.trim(), path);
    const tokens = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(tokens(b), tokens(a), path);
  }
});

test('every domain unit and reason code has a translation', () => {
  for (const d of [en, es]) {
    for (const u of UNIT_CODES) assert.ok(d.units[u].one && d.units[u].other, u);
    for (const r of [...ADD_REASONS, ...REMOVE_REASONS]) assert.ok(d.reasons[r], r);
  }
});

test('every error code the app can produce has a message in both languages', () => {
  const codes = [
    'quantity.notNumber', 'quantity.notFinite', 'quantity.notInteger', 'quantity.negative', 'quantity.zero', 'quantity.tooLarge',
    'item.notFound', 'item.duplicateId', 'item.invalidId', 'item.archived', 'item.notArchived', 'name.empty', 'name.tooLong',
    'sku.tooLong', 'note.tooLong', 'unit.invalid', 'unit.changeWithStock', 'reason.invalid', 'stock.insufficient', 'changes.empty',
    'operation.invalid', 'import.notJson', 'import.format', 'import.version', 'import.shape', 'import.chain', 'import.replay',
    'import.currentRevision', 'revision.stale', 'workspace.notFound', 'workspace.exists', 'workspace.archived', 'workspace.nameEmpty',
    'workspace.nameTooLong', 'workspace.notArchived', 'workspace.confirmMismatch', 'import.tooLarge', 'import.documents', 'storage.quotaExceeded',
    'storage.upgradeFailed', 'checkout.noItems', 'checkout.tooManyItems', 'checkout.duplicateItem', 'checkout.itemUnavailable',
    'checkout.invalidLocale', 'base.missing', 'base.notAncestor', 'document.unknown', 'document.crossWorkspace', 'document.notOpen',
    'document.cancelled', 'document.identityMismatch', 'document.notPending', 'submission.shape', 'submission.identityMismatch',
    'submission.itemNotInDocument', 'submission.duplicateChange', 'submission.unsupportedField', 'submission.tooManyChanges',
    'submission.payloadMismatch', 'batch.empty', 'batch.duplicateDocument', 'batch.notFound', 'batch.notDraft', 'merge.stale',
    'merge.notReady', 'resolution.unknownChange', 'resolution.invalidAction', 'resolution.amountInvalid',
    'resolution.amountExceedsRequest', 'resolution.reasonRequired', 'resolution.insufficientStock', 'resolution.invalidChoice',
    'resolution.tooLarge', 'storage.unavailable', 'storage.failed',
    'scan.evidence', 'scan.mismatch', 'qr.notFound', 'qr.format', 'qr.template', 'qr.mismatch', 'image.empty', 'image.unsupported',
    'image.tooLarge', 'geometry.degenerate', 'pdf.tooManyItems', 'pdf.linesMismatch', 'pdf.failed', 'app.chunkFailed',
  ] as const satisfies readonly AppErrorCode[];
  for (const code of codes) {
    const [group, key] = code.split('.') as [string, string];
    for (const d of [en, es]) assert.ok((d.errors as unknown as Record<string, Record<string, string>>)[group]?.[key], code);
  }
});

test('formatters pluralize units and interpolate localized numbers', () => {
  const fe = createFormatters('en', en);
  const fs = createFormatters('es', es);
  assert.equal(fe.quantity(1, 'box'), '1 box');
  assert.equal(fe.quantity(3, 'box'), '3 boxes');
  assert.equal(fs.quantity(1, 'box'), '1 caja');
  assert.equal(fs.quantity(1200, 'box'), '1200 cajas');
  assert.equal(fe.error({ code: 'stock.insufficient', details: { available: 3, requested: 6 } }), 'Not enough stock: 3 available, 6 requested. Nothing was changed.');
});
