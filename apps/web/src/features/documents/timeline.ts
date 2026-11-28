// Read-only timeline of one printed document, derived only from records that
// already exist: the checkout, its recorded submission, and the revision that
// processed it. Nothing here is stored, and no event is inferred that the
// records do not show. Not recorded (so never shown): adding to the review
// batch, individual review decisions, discarded or duplicate scans, and who
// did anything.
import type { DocumentCheckout, DocumentSubmission, EntryMethod, Revision, ScanEvidence } from '@paperloop/core';

export type TimelineEvent =
  | { readonly kind: 'created'; readonly at: string; readonly baseSequence: number }
  | {
      readonly kind: 'received';
      readonly at: string;
      readonly method: EntryMethod;
      readonly quality: ScanEvidence['quality'] | null;
      readonly source: ScanEvidence['source'] | null;
    }
  | { readonly kind: 'merged' | 'rejected'; readonly at: string; readonly revisionId: Revision['id']; readonly sequence: number }
  | { readonly kind: 'cancelled'; readonly at: string };

type Processing = Pick<Revision, 'id' | 'sequence' | 'createdAt'>;

const ORDER: Record<TimelineEvent['kind'], number> = { created: 0, received: 1, merged: 2, rejected: 2, cancelled: 3 };

/**
 * Events in time order (ties keep the lifecycle order).
 * `processing` is the revision named by `checkout.mergedRevisionId`, when loaded.
 * A cancelled document is final, so its `updatedAt` is the cancellation time.
 */
export function deriveTimeline(
  checkout: Pick<DocumentCheckout, 'createdAt' | 'updatedAt' | 'status' | 'baseSequence' | 'mergedRevisionId'>,
  submission: Pick<DocumentSubmission, 'receivedAt' | 'entryMethod' | 'scan'> | undefined,
  processing: Processing | undefined,
): TimelineEvent[] {
  const events: TimelineEvent[] = [{ kind: 'created', at: checkout.createdAt, baseSequence: checkout.baseSequence }];
  if (submission) {
    events.push({
      kind: 'received',
      at: submission.receivedAt,
      method: submission.entryMethod,
      quality: submission.scan?.quality ?? null,
      source: submission.scan?.source ?? null,
    });
  }
  if ((checkout.status === 'merged' || checkout.status === 'rejected') && processing && processing.id === checkout.mergedRevisionId) {
    events.push({ kind: checkout.status, at: processing.createdAt, revisionId: processing.id, sequence: processing.sequence });
  }
  if (checkout.status === 'cancelled') events.push({ kind: 'cancelled', at: checkout.updatedAt });
  return events
    .map((event, index) => ({ event, index }))
    .sort((a, b) => (a.event.at < b.event.at ? -1 : a.event.at > b.event.at ? 1 : ORDER[a.event.kind] - ORDER[b.event.kind] || a.index - b.index))
    .map(({ event }) => event);
}
