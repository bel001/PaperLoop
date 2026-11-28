// Pure helpers for the scanner page: identifying the document from its QR
// code and turning recognized and confirmed values into a submission with
// scan evidence. No DOM, so they run in Node tests.

import { SCAN_FIELD_MAX, type DocumentCheckout, type ScanEvidence, type ScanFieldEvidence } from '@paperloop/core';
import { parseQrPayload, qrMatches, TEMPLATE_VERSION, type FieldReading } from '@paperloop/documents';
import type { AppError } from '../../storage/errors.ts';

/** Finds the checkout a scanned QR text was printed for, or explains why not. */
export function identify(qrText: string, checkouts: readonly DocumentCheckout[]): { ok: true; checkout: DocumentCheckout } | { ok: false; error: AppError } {
  const parsed = parseQrPayload(qrText);
  if (!parsed.ok) return { ok: false, error: { code: parsed.error } };
  const checkout = checkouts.find((c) => c.documentId === parsed.value.documentId);
  if (!checkout) return { ok: false, error: { code: 'document.unknown' } };
  if (!qrMatches(parsed.value, checkout)) return { ok: false, error: { code: 'qr.mismatch' } };
  if (checkout.status === 'cancelled') return { ok: false, error: { code: 'document.cancelled' } };
  return { ok: true, checkout };
}

export const fieldKey = (r: Pick<FieldReading, 'itemId' | 'field'>) => `${r.itemId}:${r.field}`;

/** The value to propose for a field: what was read, or nothing when unclear. */
export const initialValue = (r: FieldReading): string => (r.status === 'unclear' ? '' : String(r.value ?? 0));

/** Parses a confirmed value: digits only, 0–999. */
export function readValue(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return n <= SCAN_FIELD_MAX ? n : null;
}

export interface ScanMeta {
  readonly imageSha256: string;
  readonly capturedAt: string;
  readonly source: 'camera' | 'upload';
  readonly qr: string;
  readonly quality: ScanEvidence['quality'];
}

/**
 * Builds the submission payload. Returns the keys of fields without a valid
 * confirmed value instead, so the page can point at them.
 */
export function buildScanSubmission(
  checkout: DocumentCheckout,
  readings: readonly FieldReading[],
  values: Readonly<Record<string, string>>,
  meta: ScanMeta,
  note: string,
): { ok: true; payload: Record<string, unknown> } | { ok: false; missing: string[] } {
  const missing: string[] = [];
  const fields: ScanFieldEvidence[] = [];
  for (const r of readings) {
    const final = readValue(values[fieldKey(r)] ?? '');
    if (final === null) {
      missing.push(fieldKey(r));
      continue;
    }
    fields.push({
      itemId: r.itemId,
      field: r.field,
      status: r.status,
      recognized: r.status === 'unclear' ? null : (r.value ?? 0),
      confidence: r.status === 'unclear' ? 0 : Math.round(r.confidence * 100) / 100,
      final,
    });
  }
  if (missing.length > 0) return { ok: false, missing };
  const scan: ScanEvidence = {
    imageSha256: meta.imageSha256,
    capturedAt: meta.capturedAt,
    source: meta.source,
    templateVersion: TEMPLATE_VERSION,
    qr: meta.qr,
    quality: meta.quality,
    fields,
    corrected: fields.some((f) => f.final !== f.recognized),
  };
  return {
    ok: true,
    payload: {
      documentId: checkout.documentId,
      branchId: checkout.branchId,
      workspaceId: checkout.workspaceId,
      baseRevisionId: checkout.baseRevisionId,
      schemaVersion: 1,
      entryMethod: 'scan',
      changes: fields.filter((f) => f.final > 0).map((f) => ({ kind: f.field, itemId: f.itemId, amount: f.final })),
      note,
      scan,
    },
  };
}

/** Lowercase hex SHA-256 of the image file, so a kept photo can be matched to its record. */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
