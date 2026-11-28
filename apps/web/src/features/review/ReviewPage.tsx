import {
  planMerge,
  type Decision,
  type Decisions,
  type DocumentCheckout,
  type ItemPlan,
  type MergeConflict,
  type MergePlan,
  type PlannedChange,
  type ReviewBatch,
  type UnitCode,
} from '@paperloop/core';
import { CircleCheck, GitMerge, Trash2, TriangleAlert, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { useDocuments, useRevision, type DocumentsView } from '../../storage/queries.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Badge, Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { describeChange } from '../documents/describe.ts';
import { shortId } from '../documents/lookup.ts';
import { DocumentId } from '../documents/shared.tsx';

/** The Conflicts page: review a batch of submitted documents and confirm the merge. */
export function ReviewPage() {
  const { t } = useI18n();
  const toast = useToast();
  const { workspace } = useWorkspaceView();
  const documents = useDocuments(workspace.id);
  // Batches this tab is closing itself (confirm, discard, removing the last
  // document). Any other draft that stops being a draft was closed elsewhere.
  const closingHere = useRef(new Set<string>());
  const lastDraftId = useRef<string | null>(null);
  const [closedElsewhere, setClosedElsewhere] = useState<ReviewBatch | null>(null);
  const markClosing = useCallback((batchId: string, closing: boolean) => {
    if (closing) closingHere.current.add(batchId);
    else closingHere.current.delete(batchId);
  }, []);

  useEffect(() => {
    if (!documents) return;
    const draftId = documents.draft?.id ?? null;
    const previous = lastDraftId.current;
    lastDraftId.current = draftId;
    if (!previous || previous === draftId || closingHere.current.has(previous)) return;
    const closed = documents.batches.find((b) => b.id === previous);
    if (!closed || closed.status === 'draft') return;
    setClosedElsewhere(closed);
    // The toast regions are live regions that already exist, so screen
    // readers announce this even though the batch UI just disappeared.
    toast(closed.status === 'merged' ? t.review.toastMergedElsewhere : t.review.toastDiscardedElsewhere);
  }, [documents, toast, t]);

  if (!documents) return <Loading />;
  const pendingOutside = documents.checkouts.filter((c) => c.status === 'submitted' && !documents.draft?.documentIds.includes(c.documentId));
  return (
    <div className="page">
      <PageHeader eyebrow={workspace.name} title={t.review.title} description={t.review.intro} />
      {workspace.archived === 1 && <Notice tone="warning">{t.workspaces.archivedNotice}</Notice>}
      {closedElsewhere && <ClosedElsewhere key={closedElsewhere.id} batch={closedElsewhere} onDismiss={() => setClosedElsewhere(null)} />}
      {pendingOutside.length > 0 && <PendingCard pending={pendingOutside} />}
      {documents.draft && documents.draft.documentIds.length > 0 ? (
        <BatchReview key={documents.draft.id} batch={documents.draft} documents={documents} markClosing={markClosing} />
      ) : (
        <p className="empty">{pendingOutside.length > 0 ? t.review.batchEmpty : t.review.nothing}</p>
      )}
    </div>
  );
}

/** Shown when another tab or window confirmed or discarded the batch this tab was reviewing. */
function ClosedElsewhere({ batch, onDismiss }: { batch: ReviewBatch; onDismiss: () => void }) {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const revision = useRevision(batch.revisionId ?? undefined);
  const ref = useRef<HTMLDivElement>(null);
  const merged = batch.status === 'merged';
  useEffect(() => {
    // The batch UI (and maybe an open dialog) just unmounted, so focus fell to
    // the page body. Move it here; never take focus from a control in use.
    const active = document.activeElement;
    if (!active || active === document.body) ref.current?.focus();
  }, []);
  return (
    <div ref={ref} tabIndex={-1} className="focus-target" data-testid="closed-elsewhere">
      <Notice tone={merged ? 'info' : 'warning'}>
        <p className="notice__title">{merged ? t.review.mergedElsewhereTitle : t.review.discardedElsewhereTitle}</p>
        <p>{merged ? t.review.mergedElsewhereBody : t.review.discardedElsewhereBody}</p>
        <p className="button-row">
          {merged && revision && (
            <Link className="button button--secondary button--small" to={`${workspacePath(workspace.id)}/history/${encodeURIComponent(revision.id)}`}>
              {format(t.review.viewRevision, { n: revision.sequence })}
            </Link>
          )}
          <button type="button" className="button button--ghost button--small" onClick={onDismiss}>
            {t.common.dismiss}
          </button>
        </p>
      </Notice>
    </div>
  );
}

function PendingCard({ pending }: { pending: readonly DocumentCheckout[] }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const { workspace } = useWorkspaceView();
  const add = async (ids: string[]) => {
    const result = await repository.addToBatch(workspace.id, ids as DocumentCheckout['documentId'][]);
    if (!result.ok) toast(f.error(result.error), 'error');
  };
  return (
    <section className="card" aria-labelledby="review-pending">
      <h2 id="review-pending" className="card__title">
        {t.review.pendingTitle}
      </h2>
      <ul className="chip-list">
        {pending.map((c) => (
          <li key={c.documentId} className="chip">
            <DocumentId id={c.documentId} />
            <button type="button" className="button button--secondary button--small" onClick={() => add([c.documentId])} aria-label={`${t.review.add}: ${c.documentId}`}>
              {t.review.add}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

type MarkClosing = (batchId: string, closing: boolean) => void;

function BatchReview({ batch, documents, markClosing }: { batch: ReviewBatch; documents: DocumentsView; markClosing: MarkClosing }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const { workspace, current } = useWorkspaceView();
  const saved = documents.resolutions.get(batch.id)?.decisions;
  const [local, setLocal] = useState<Decisions | null>(null);
  const decisions = local ?? saved ?? {};
  // The revision the operator has reviewed. If another tab moves the
  // workspace, the plan below is recalculated, and confirming requires
  // acknowledging the new data first (otherwise it fails as stale).
  const [reviewedId, setReviewedId] = useState(current.id);
  const [confirming, setConfirming] = useState(false);
  const readOnly = workspace.archived === 1;

  const entries = batch.documentIds.flatMap((id) => {
    const checkout = documents.checkouts.find((c) => c.documentId === id);
    const submission = documents.submissions.get(id);
    return checkout && submission ? [{ checkout, submission }] : [];
  });
  const result = useMemo(
    () => planMerge({ workspaceId: workspace.id, workspaceArchived: workspace.archived === 1, current, entries, decisions }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workspace.id, workspace.archived, current, documents, batch, decisions],
  );

  const update = (key: string, decision: Decision | null) => {
    const next: Record<string, Decision> = { ...decisions };
    if (decision) next[key] = decision;
    else delete next[key];
    setLocal(next);
    void repository.saveDecisions(batch.id, next).then((r) => {
      if (!r.ok) toast(f.error(r.error), 'error');
    });
  };

  const remove = async (documentId: DocumentCheckout['documentId']) => {
    // Removing the last document discards the batch: that is this tab's doing.
    const last = batch.documentIds.length === 1;
    if (last) markClosing(batch.id, true);
    const r = await repository.removeFromBatch(batch.id, documentId);
    if (!r.ok) {
      if (last) markClosing(batch.id, false);
      toast(f.error(r.error), 'error');
    } else setLocal(null);
  };
  const discard = async () => {
    markClosing(batch.id, true);
    const r = await repository.discardBatch(batch.id);
    if (!r.ok) markClosing(batch.id, false);
    toast(r.ok ? t.review.toastDiscarded : f.error(r.error), r.ok ? 'success' : 'error');
  };

  return (
    <>
      <section className="card" aria-labelledby="review-batch">
        <div className="card__header">
          <h2 id="review-batch" className="card__title">
            <GitMerge aria-hidden="true" />
            {t.review.batchTitle}
          </h2>
          {result.ok && (
            <span className={`status-pill ${result.value.ready ? 'status-pill--ok' : 'status-pill--warning'}`} role="status">
              {result.value.ready ? <CircleCheck aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
              {result.value.ready ? t.review.ready : t.review.notReady}
              {result.value.conflicts.length > 0 && ` · ${f.count(t.review.conflicts, result.value.conflicts.length)}`}
            </span>
          )}
        </div>
        <ul className="chip-list">
          {batch.documentIds.map((id) => (
            <li key={id} className="chip">
              <Link to={`${workspacePath(workspace.id)}/documents/${encodeURIComponent(id)}`}>
                <DocumentId id={id} />
              </Link>
              {!readOnly && (
                <button type="button" className="icon-button icon-button--small" onClick={() => remove(id)} aria-label={`${t.review.remove}: ${id}`} title={t.review.remove}>
                  <X aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <p className="muted small">
          {format(t.review.current, { n: current.sequence })} · {t.review.conservative}
        </p>
      </section>

      {reviewedId !== current.id && (
        <Notice tone="warning" role="alert">
          <p>{f.error({ code: 'merge.stale' })}</p>
          <p>
            <button type="button" className="button button--secondary button--small" onClick={() => setReviewedId(current.id)}>
              {format(t.review.acknowledge, { n: current.sequence })}
            </button>
          </p>
        </Notice>
      )}

      {!result.ok ? (
        <Notice tone="error" role="alert">
          {f.error(result.error)}
        </Notice>
      ) : (
        <>
          {result.value.items.map((item) => (
            <ItemReview key={item.itemId} item={item} plan={result.value} documents={documents} decisions={decisions} onDecide={update} readOnly={readOnly} />
          ))}
          <GlobalIssues plan={result.value} />
          {!readOnly && (
            <div className="button-row button-row--end review-actions">
              <button type="button" className="button button--ghost button--danger" onClick={discard}>
                <Trash2 aria-hidden="true" />
                {t.review.discard}
              </button>
              <button type="button" className="button button--primary" disabled={!result.value.ready} onClick={() => setConfirming(true)}>
                <GitMerge aria-hidden="true" />
                {t.review.confirm}
              </button>
            </div>
          )}
          {confirming && (
            <ConfirmDialog
              plan={result.value}
              batch={batch}
              decisions={decisions}
              reviewedId={reviewedId}
              markClosing={markClosing}
              onClose={() => setConfirming(false)}
            />
          )}
        </>
      )}
    </>
  );
}

function conflictText(conflict: MergeConflict, unit: UnitCode, i18n: ReturnType<typeof useI18n>): string {
  const { t, f } = i18n;
  switch (conflict.code) {
    case 'stock.combinedInsufficient':
      return format(t.review.shortage, { requested: f.quantity(conflict.requested, unit), available: f.quantity(conflict.available, unit), shortage: f.quantity(conflict.shortage, unit) });
    case 'stock.insufficientCurrent':
      return format(t.review.shortageSingle, { requested: f.quantity(conflict.requested, unit), available: f.quantity(conflict.available, unit) });
    case 'stock.overflow':
      return t.review.overflow;
    case 'field.divergent':
      return t.review.divergent;
    case 'item.archived':
      return t.review.archivedItem;
    case 'item.missing':
      return t.review.missingItem;
  }
}

interface ItemReviewProps {
  readonly item: ItemPlan;
  readonly plan: MergePlan;
  readonly documents: DocumentsView;
  readonly decisions: Decisions;
  readonly onDecide: (key: string, decision: Decision | null) => void;
  readonly readOnly: boolean;
}

function ItemReview({ item, plan, documents, decisions, onDecide, readOnly }: ItemReviewProps) {
  const i18n = useI18n();
  const { t, f } = i18n;
  const changes = plan.changes.filter((c) => c.change.itemId === item.itemId);
  const line = documents.checkouts.flatMap((c) => c.lines).find((l) => l.itemId === item.itemId);
  const unit = item.current?.unit ?? line?.unit ?? 'unit';
  const name = item.current?.name ?? line?.name ?? item.itemId;
  const conflicts = plan.conflicts.filter((c) => c.itemId === item.itemId);
  const itemIssues = plan.issues.filter((i) => i.key === item.itemId);
  const divergent = conflicts.filter((c): c is Extract<MergeConflict, { code: 'field.divergent' }> => c.code === 'field.divergent');

  return (
    <section className={`card review-item${conflicts.length ? ' review-item--conflict' : ''}`} aria-labelledby={`ri-${item.itemId}`} data-item={name}>
      <div className="review-item__head">
        <h2 id={`ri-${item.itemId}`} className="card__title">
          {name}
        </h2>
        {item.current && (
          <span className="review-item__stock" data-testid="available">
            {format(t.review.available, { qty: f.quantity(item.current.quantity, unit) })}
          </span>
        )}
      </div>
      {conflicts
        .filter((c) => c.code !== 'field.divergent')
        .map((c) => (
          <Notice key={c.code} tone="warning">
            <p className="notice__title">{conflictText(c, unit, i18n)}</p>
          </Notice>
        ))}
      {itemIssues.map((issue) => (
        <Notice key={issue.code} tone="error" role="alert">
          {f.error(issue)}
        </Notice>
      ))}

      <ul className="review-changes">
        {changes.map((change) => (
          <ChangeRow key={change.key} change={change} unit={unit} decision={decisions[change.key]} plan={plan} onDecide={onDecide} readOnly={readOnly || change.conflict === 'field.divergent'} />
        ))}
      </ul>

      {divergent.map((conflict) => (
        <fieldset key={conflict.key} className="segmented segmented--stack">
          <legend>
            {t.review.kinds[conflict.field]} · {t.review.divergent}
          </legend>
          <label className="segmented__option">
            <input
              type="radio"
              name={conflict.key}
              disabled={readOnly}
              checked={decisions[conflict.key]?.action === 'choose' && (decisions[conflict.key] as { source: string }).source === 'current'}
              onChange={() => onDecide(conflict.key, { action: 'choose', source: 'current' })}
            />
            <span>{format(t.review.keepCurrent, { value: String(conflict.current) })}</span>
          </label>
          {conflict.proposals.map((p) => (
            <label key={p.key} className="segmented__option">
              <input
                type="radio"
                name={conflict.key}
                disabled={readOnly}
                checked={decisions[conflict.key]?.action === 'choose' && (decisions[conflict.key] as { source: string }).source === p.documentId}
                onChange={() => onDecide(conflict.key, { action: 'choose', source: p.documentId })}
              />
              <span>{format(t.review.useDocument, { value: String(p.value), id: shortId(p.documentId) })}</span>
            </label>
          ))}
          {plan.issues
            .filter((i) => i.key === conflict.key)
            .map((i) => (
              <p key={i.code} className="field__error">
                {f.error(i)}
              </p>
            ))}
        </fieldset>
      ))}

      {item.result !== null && item.current && (
        <p className="review-item__result" data-testid="result">
          {format(t.review.resultLine, { before: f.quantity(item.current.quantity, unit), after: f.quantity(item.result, unit) })}
        </p>
      )}
    </section>
  );
}

interface ChangeRowProps {
  readonly change: PlannedChange;
  readonly unit: UnitCode;
  readonly decision: Decision | undefined;
  readonly plan: MergePlan;
  readonly onDecide: (key: string, decision: Decision | null) => void;
  readonly readOnly: boolean;
}

function ChangeRow({ change, unit, decision, plan, onDecide, readOnly }: ChangeRowProps) {
  const { t, f } = useI18n();
  const issues = plan.issues.filter((i) => i.key === change.key);
  const isWithdraw = change.change.kind === 'withdraw';
  const requested = change.change.kind === 'set' ? 0 : change.change.amount;
  const rejecting = decision?.action === 'reject' || (decision?.action === 'allocate' && decision.amount === 0);
  const partial = decision?.action === 'allocate' && decision.amount > 0 && decision.amount < requested;
  const reasonValue = decision && 'reason' in decision ? (decision.reason ?? '') : '';
  const [allocText, setAllocText] = useState(decision?.action === 'allocate' ? String(decision.amount) : '');
  useEffect(() => {
    if (decision?.action !== 'allocate') setAllocText('');
  }, [decision]);
  const outcome = change.outcome;
  const outcomeText = !outcome
    ? t.review.outcome.pending
    : outcome.status === 'rejected'
      ? format(t.review.outcome.rejected, { reason: outcome.reason })
      : outcome.status === 'applied' && 'amount' in outcome && isWithdraw
        ? `${t.review.outcome.applied}: ${f.quantity(outcome.amount, unit)}`
        : t.review.outcome[outcome.status];
  const inputId = `alloc-${change.key}`;
  const reasonId = `reason-${change.key}`;
  const docLabel = shortId(change.documentId);

  return (
    <li className={`review-change${change.conflict ? ' review-change--conflict' : ''}`} data-change={change.key}>
      <div className="review-change__head">
        <DocumentId id={change.documentId} />
        <span className="review-change__what">{describeChange(change.change, unit, t, f)}</span>
        <span className={`review-change__outcome${outcome ? '' : ' review-change__outcome--pending'}`}>{outcomeText}</span>
      </div>
      <p className="muted small">
        {change.change.kind === 'set'
          ? `${format(t.review.printed, { qty: String(change.base) })} · ${format(t.review.now, { value: String(change.current ?? '—') })}`
          : format(t.review.printed, { qty: f.quantity(Number(change.base), unit) })}
      </p>
      {!readOnly && (
        <div className="review-change__controls">
          {isWithdraw && !rejecting && change.conflict !== 'item.archived' && change.conflict !== 'item.missing' && (
            <div className="field field--inline">
              <label htmlFor={inputId}>
                {t.review.allocation} <span className="sr-only">{docLabel}</span>
              </label>
              <div className="alloc-row">
              <input
                id={inputId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={allocText}
                placeholder={change.conflict ? '' : String(requested)}
                aria-invalid={issues.length > 0 ? true : undefined}
                aria-describedby={issues.length > 0 ? `${inputId}-error` : undefined}
                onChange={(e) => {
                  const text = e.target.value;
                  setAllocText(text);
                  if (!text.trim()) onDecide(change.key, null);
                  else onDecide(change.key, { action: 'allocate', amount: /^\d+$/.test(text.trim()) ? Number(text.trim()) : Number.NaN, ...(reasonValue ? { reason: reasonValue } : {}) });
                }}
              />
              <span className="muted">/ {f.number.format(requested)}</span>
              </div>
            </div>
          )}
          {(rejecting || partial) && (
            <div className="field field--inline field--grow">
              <label htmlFor={reasonId}>{rejecting ? t.review.reason : t.review.reasonOptional}</label>
              <input
                id={reasonId}
                type="text"
                autoComplete="off"
                maxLength={280}
                value={reasonValue}
                onChange={(e) => {
                  const reason = e.target.value;
                  if (decision?.action === 'reject') onDecide(change.key, { action: 'reject', reason });
                  else if (decision?.action === 'allocate') onDecide(change.key, reason ? { ...decision, reason } : { action: 'allocate', amount: decision.amount });
                }}
              />
            </div>
          )}
          {decision ? (
            <button type="button" className="button button--ghost button--small" onClick={() => onDecide(change.key, null)}>
              <Undo2 aria-hidden="true" />
              {t.review.undo}
            </button>
          ) : null}
          {!rejecting && (
            <button
              type="button"
              className="button button--ghost button--danger button--small"
              onClick={() => onDecide(change.key, { action: 'reject', reason: '' })}
              aria-label={`${t.review.reject}: ${docLabel}`}
            >
              {t.review.reject}
            </button>
          )}
        </div>
      )}
      {issues.map((issue) => (
        <p key={issue.code} id={`${inputId}-error`} className="field__error">
          {f.error(issue)}
        </p>
      ))}
    </li>
  );
}

function GlobalIssues({ plan }: { plan: MergePlan }) {
  const { t, f } = useI18n();
  const known = new Set([...plan.changes.map((c) => c.key), ...plan.items.map((i) => i.itemId), ...plan.conflicts.flatMap((c) => ('key' in c ? [c.key] : []))]);
  const global = plan.issues.filter((i) => !known.has(i.key));
  if (global.length === 0) return null;
  return (
    <Notice tone="error" role="alert">
      <p className="notice__title">{t.review.issues}</p>
      {global.map((i) => (
        <p key={`${i.code}-${i.key}`}>{f.error(i)}</p>
      ))}
    </Notice>
  );
}

interface ConfirmProps {
  readonly plan: MergePlan;
  readonly batch: ReviewBatch;
  readonly decisions: Decisions;
  readonly reviewedId: string;
  readonly markClosing: MarkClosing;
  readonly onClose: () => void;
}

function ConfirmDialog({ plan, batch, decisions, reviewedId, markClosing, onClose }: ConfirmProps) {
  const { t, f } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { workspace, current } = useWorkspaceView();
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    markClosing(batch.id, true);
    const result = await repository.confirmMerge(batch.id, reviewedId as typeof current.id, decisions);
    setBusy(false);
    if (!result.ok) {
      // Not closed by this tab after all: if another tab won the race, the
      // page shows the "confirmed in another tab" notice instead.
      markClosing(batch.id, false);
      setError(result.error);
      return;
    }
    toast(format(t.review.toastMerged, { n: result.value.sequence }));
    onClose();
    navigate(`${workspacePath(workspace.id)}/history/${encodeURIComponent(result.value.id)}`);
  };
  return (
    <Dialog
      title={t.review.confirmTitle}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose} data-autofocus>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {t.review.confirmButton}
          </button>
        </>
      }
    >
      <p>{format(t.review.confirmBody, { n: plan.currentSequence + 1 })}</p>
      {error && (
        <Notice tone="error" role="alert">
          {f.error(error)}
        </Notice>
      )}
      {plan.effects.length === 0 ? (
        <p className="muted">{t.review.noEffects}</p>
      ) : (
        <ul className="effect-list">
          {plan.effects.map((effect) => {
            const item = current.state.items[effect.itemId];
            const after = plan.resultState?.items[effect.itemId];
            if (!item || !after) return null;
            return (
              <li key={effect.itemId}>
                <strong>{item.name}</strong>
                <span>{format(t.review.resultLine, { before: f.quantity(item.quantity, item.unit), after: f.quantity(after.quantity, after.unit) })}</span>
                {effect.set.name !== undefined && <span>{`${t.review.kinds.name}: “${after.name}”`}</span>}
                {effect.set.minimum !== undefined && <span>{`${t.review.kinds.minimum}: ${f.number.format(after.minimum)}`}</span>}
              </li>
            );
          })}
        </ul>
      )}
      <p className="muted small">
        {plan.documentIds.map((id) => shortId(id)).join(' · ')}
      </p>
    </Dialog>
  );
}
