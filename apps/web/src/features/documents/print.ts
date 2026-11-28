// Builds the printable PDF of a checkout. pdf-lib and the QR encoder are
// loaded only here, on demand. Labels follow the document's language, not
// the interface language; the QR code and the layout are the same in both.

import type { DocumentCheckout } from '@paperloop/core';
import { MAX_PRINTABLE_ITEMS } from '@paperloop/documents';
import { format, type Dictionary } from '../../i18n/dictionary.ts';
import { en } from '../../i18n/en.ts';
import { es } from '../../i18n/es.ts';
import { createFormatters } from '../../i18n/messages.ts';
import type { AppError } from '../../storage/errors.ts';
import { shortId } from './lookup.ts';

export const canPrint = (checkout: DocumentCheckout) => checkout.lines.length <= MAX_PRINTABLE_ITEMS;

export async function documentPdf(checkout: DocumentCheckout, workspaceName: string): Promise<{ ok: true; value: Uint8Array } | { ok: false; error: AppError }> {
  if (!canPrint(checkout)) return { ok: false, error: { code: 'pdf.tooManyItems', details: { max: MAX_PRINTABLE_ITEMS } } };
  const t: Dictionary = checkout.locale === 'es' ? es : en;
  const f = createFormatters(checkout.locale, t);
  let renderDocumentPdf: typeof import('@paperloop/documents/pdf').renderDocumentPdf;
  try {
    ({ renderDocumentPdf } = await import('@paperloop/documents/pdf'));
  } catch {
    return { ok: false, error: { code: 'app.chunkFailed' } };
  }
  try {
    const result = await renderDocumentPdf({
      checkout,
      labels: {
        title: t.print.title,
        workspace: t.print.workspace,
        document: t.print.document,
        baseRevision: t.print.baseRevision,
        created: t.print.created,
        instructions: [t.print.instructions.fill, t.print.instructions.empty, t.print.instructions.care],
        fields: { withdraw: t.print.withdraw, add: t.print.add },
        footer: t.print.footer,
      },
      workspaceName,
      baseRevisionText: `${format(t.print.revision, { n: checkout.baseSequence })} · ${checkout.baseRevisionId}`,
      createdText: f.date(checkout.createdAt),
      lines: checkout.lines.map((line) => ({
        name: line.name,
        details: [
          line.sku ? format(t.print.sku, { sku: line.sku }) : '',
          format(t.print.printed, { qty: f.quantity(line.quantity, line.unit) }),
          format(t.print.minimum, { n: f.number.format(line.minimum) }),
        ]
          .filter(Boolean)
          .join(' · '),
      })),
    });
    if (!result.ok) return { ok: false, error: { code: result.error, details: { max: MAX_PRINTABLE_ITEMS } } };
    return result;
  } catch {
    return { ok: false, error: { code: 'pdf.failed' } };
  }
}

/** Saves the PDF through a temporary link. */
export function savePdf(bytes: Uint8Array, checkout: DocumentCheckout) {
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `paperloop-${shortId(checkout.documentId)}.pdf`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
