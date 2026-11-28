import type { CheckoutLine, EntryMethod, ItemId, ScanEvidence } from '@paperloop/core';
import { PenLine, ScanLine } from 'lucide-react';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { Badge, type BadgeTone } from '../../ui/Page.tsx';

export const QUALITY_TONES: Record<ScanEvidence['quality'], BadgeTone> = { good: 'ok', check: 'low', poor: 'out' };

/** "Manual transcription" or "Scanned", always with an icon and text. */
export function EntryBadge({ method }: { method: EntryMethod }) {
  const { t } = useI18n();
  const Icon = method === 'scan' ? ScanLine : PenLine;
  return (
    <Badge tone="imported">
      <Icon aria-hidden="true" className="badge__icon" />
      <span data-testid="entry-method">{t.documents.entry[method]}</span>
    </Badge>
  );
}

/** How a scanned submission was obtained: photo hash, source, quality, and what was read versus confirmed. */
export function ScanDetails({ scan, lines, nameOf }: { scan: ScanEvidence; lines?: readonly CheckoutLine[]; nameOf?: (itemId: ItemId) => string }) {
  const { t, f } = useI18n();
  const p = t.provenance;
  const name = (id: ItemId) => nameOf?.(id) ?? lines?.find((l) => l.itemId === id)?.name ?? id;
  return (
    <div className="scan-details" data-testid="scan-details">
      <dl className="details details--compact">
        <div>
          <dt>{p.captured}</dt>
          <dd>
            <time dateTime={scan.capturedAt}>{f.date(scan.capturedAt)}</time> · {t.scanner.source[scan.source]}
          </dd>
        </div>
        <div>
          <dt>{p.quality}</dt>
          <dd>
            <Badge tone={QUALITY_TONES[scan.quality]}>{t.scanner.quality[scan.quality]}</Badge>
          </dd>
        </div>
        <div>
          <dt>{p.imageHash}</dt>
          <dd>
            <code className="break small">{scan.imageSha256}</code>
          </dd>
        </div>
        <div>
          <dt>QR</dt>
          <dd>
            <code className="break small">{scan.qr}</code>
          </dd>
        </div>
        <div>
          <dt>{p.corrected}</dt>
          <dd>{scan.corrected ? p.corrected : p.notCorrected}</dd>
        </div>
      </dl>
      <div className="table-wrap">
        <table className="table table--compact">
          <thead>
            <tr>
              <th scope="col">{t.inventory.colItem}</th>
              <th scope="col">{p.readAs}</th>
              <th scope="col" className="num">
                {p.confirmed}
              </th>
            </tr>
          </thead>
          <tbody>
            {scan.fields.map((field) => (
              <tr key={`${field.itemId}:${field.field}`} data-changed={field.final !== field.recognized ? 'true' : undefined}>
                <th scope="row" className="item-name">
                  {name(field.itemId)} <span className="muted small">{field.field === 'withdraw' ? t.transcribe.withdraw : t.transcribe.add}</span>
                </th>
                <td>
                  {t.scanner.status[field.status]}
                  {field.recognized !== null && ` · ${f.number.format(field.recognized)}`}
                </td>
                <td className="num">
                  {f.number.format(field.final)}
                  {field.final !== field.recognized && (
                    <>
                      {' '}
                      <Badge tone="planned">{t.scanner.corrected}</Badge>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
