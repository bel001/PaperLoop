// The QR code identifies a printed document. Its text is the same in every
// language: `PL1:<documentId>:<templateVersion>:<check>`. The check is a
// 32-bit FNV-1a over the document's identity, so a code printed for another
// document, branch, workspace, or base revision is refused. It catches
// mix-ups and damaged codes; it is not a security feature.

import { isDocumentId, type DocumentCheckout, type DocumentId } from '@paperloop/core';
import { TEMPLATE_VERSION } from './template.ts';

export const QR_PREFIX = 'PL1';

export interface QrPayload {
  readonly documentId: DocumentId;
  readonly templateVersion: number;
  readonly check: string;
}

export type QrErrorCode = 'qr.format' | 'qr.template' | 'qr.mismatch';

type Identity = Pick<DocumentCheckout, 'documentId' | 'branchId' | 'workspaceId' | 'baseRevisionId'>;

/** FNV-1a, 32 bits, over UTF-16 code units, as 8 hex digits. */
export function fnv1a32(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export const qrCheck = (identity: Identity, templateVersion: number): string =>
  fnv1a32([identity.documentId, identity.branchId, identity.workspaceId, identity.baseRevisionId, templateVersion].join('|'));

export function encodeQrPayload(identity: Identity, templateVersion = TEMPLATE_VERSION): string {
  return `${QR_PREFIX}:${identity.documentId}:${templateVersion}:${qrCheck(identity, templateVersion)}`;
}

/** Parses the text of a scanned code. Does not consult any stored document. */
export function parseQrPayload(text: string): { ok: true; value: QrPayload } | { ok: false; error: QrErrorCode } {
  const parts = text.split(':');
  if (parts.length !== 4 || parts[0] !== QR_PREFIX) return { ok: false, error: 'qr.format' };
  const [, documentId, version, check] = parts as [string, string, string, string];
  if (!isDocumentId(documentId) || !/^[1-9]\d{0,3}$/.test(version) || !/^[0-9a-f]{8}$/.test(check)) return { ok: false, error: 'qr.format' };
  const templateVersion = Number(version);
  if (templateVersion !== TEMPLATE_VERSION) return { ok: false, error: 'qr.template' };
  return { ok: true, value: { documentId, templateVersion, check } };
}

/** True when a parsed code was printed for exactly this checkout. */
export const qrMatches = (payload: QrPayload, checkout: Identity): boolean =>
  payload.documentId === checkout.documentId && payload.check === qrCheck(checkout, payload.templateVersion);
