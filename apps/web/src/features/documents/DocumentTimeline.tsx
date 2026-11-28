import type { DocumentCheckout, DocumentSubmission, Revision } from '@paperloop/core';
import { Link } from 'react-router';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { Badge } from '../../ui/Page.tsx';
import { QUALITY_TONES } from './ScanDetails.tsx';
import { deriveTimeline, type TimelineEvent } from './timeline.ts';

/** Read-only list of what happened to one document, from the records that exist. */
export function DocumentTimeline({ checkout, submission, processing, base }: { checkout: DocumentCheckout; submission: DocumentSubmission | undefined; processing: Revision | undefined; base: string }) {
  const { t, f } = useI18n();
  const tl = t.documents.timeline;
  const events = deriveTimeline(checkout, submission, processing);

  const describe = (event: TimelineEvent) => {
    switch (event.kind) {
      case 'created':
        return format(tl.created, { n: event.baseSequence });
      case 'received': {
        const method = t.documents.entry[event.method];
        if (event.source === null) return format(tl.received, { method });
        return format(tl.receivedScan, { method, source: t.scanner.source[event.source] });
      }
      case 'merged':
      case 'rejected':
        return (
          <Link to={`${base}/history/${encodeURIComponent(event.revisionId)}`}>{format(event.kind === 'merged' ? tl.merged : tl.rejected, { n: event.sequence })}</Link>
        );
      case 'cancelled':
        return tl.cancelled;
    }
  };

  return (
    <section className="card" aria-labelledby="doc-timeline" data-testid="document-timeline">
      <h2 id="doc-timeline" className="card__title">
        {tl.title}
      </h2>
      <ol className="doc-timeline">
        {events.map((event) => (
          <li key={event.kind} data-event={event.kind}>
            <time dateTime={event.at}>{f.date(event.at)}</time>
            <span>{describe(event)}</span>
            {event.kind === 'received' && event.quality !== null && (
              <Badge tone={QUALITY_TONES[event.quality]}>
                {t.provenance.quality}: {t.scanner.quality[event.quality]}
              </Badge>
            )}
          </li>
        ))}
      </ol>
      <p className="muted small">{tl.limits}</p>
    </section>
  );
}
