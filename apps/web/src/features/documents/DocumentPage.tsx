import type { DocumentCheckout, MergeAppliedOperation } from '@paperloop/core';
import { MAX_PRINTABLE_ITEMS } from '@paperloop/documents';
import { ArrowLeft, Ban, Download, PenLine, Printer, ScanLine } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { useDocuments, useRevision } from '../../storage/queries.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Badge, Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { describeChange, describeOutcome } from './describe.ts';
import { DocumentTimeline } from './DocumentTimeline.tsx';
import { shortId } from './lookup.ts';
import { canPrint, documentPdf, savePdf } from './print.ts';
import { EntryBadge, ScanDetails } from './ScanDetails.tsx';
import { DocumentStatusBadge } from './shared.tsx';

export function DocumentPage() {
  const { t, f } = useI18n();
  const toast = useToast();
  const { workspace } = useWorkspaceView();
  const { documentId } = useParams();
  const documents = useDocuments(workspace.id);
  const checkout = documents?.checkouts.find((c) => c.documentId === documentId);
  const merge = useRevision(checkout?.mergedRevisionId ?? undefined);
  const [cancelling, setCancelling] = useState(false);
  const base = workspacePath(workspace.id);
  const readOnly = workspace.archived === 1;

  if (!documents || (checkout?.mergedRevisionId && merge === undefined)) return <Loading />;
  if (!checkout) {
    return (
      <div className="page page--narrow">
        <PageHeader eyebrow={workspace.name} title={t.documents.title} />
        <Notice tone="error">{t.documents.notFound}</Notice>
        <BackLink />
      </div>
    );
  }
  const submission = documents.submissions.get(checkout.documentId);
  const inBatch = documents.draft?.documentIds.includes(checkout.documentId) ?? false;
  const source = merge && merge.operation.type === 'merge.applied' ? (merge.operation as MergeAppliedOperation).sources.find((s) => s.documentId === checkout.documentId) : undefined;
  const unitOf = (itemId: string) => checkout.lines.find((l) => l.itemId === itemId)?.unit ?? 'unit';
  const nameOf = (itemId: string) => checkout.lines.find((l) => l.itemId === itemId)?.name ?? itemId;

  const addToBatch = async () => {
    const result = await repository.addToBatch(workspace.id, [checkout.documentId]);
    toast(result.ok ? t.documents.toastAddedToBatch : f.error(result.error), result.ok ? 'success' : 'error');
  };

  return (
    <div className="page page--narrow">
      <PageHeader
        eyebrow={workspace.name}
        title={`${t.provenance.document} ${shortId(checkout.documentId)}`}
        actions={<BackLink />}
      />
      <p className="badges-row">
        <DocumentStatusBadge status={checkout.status} />
        {inBatch && <Badge tone="current">{t.documents.inBatch}</Badge>}
      </p>

      <section className="card" aria-labelledby="doc-identity">
        <h2 id="doc-identity" className="card__title">
          {t.history.details}
        </h2>
        <dl className="details">
          <Detail label={t.documents.documentId}>
            <code className="break" data-testid="document-id">
              {checkout.documentId}
            </code>
          </Detail>
          <Detail label={t.documents.branchId}>
            <code className="break">{checkout.branchId}</code>
          </Detail>
          <Detail label={t.documents.base}>
            <Link to={`${base}/history/${encodeURIComponent(checkout.baseRevisionId)}`}>{format(t.history.revision, { n: checkout.baseSequence })}</Link>
          </Detail>
          <Detail label={t.documents.language}>{checkout.locale === 'es' ? 'Español' : 'English'}</Detail>
          <Detail label={t.documents.schema}>v{checkout.schemaVersion}</Detail>
          <Detail label={t.documents.created}>
            <time dateTime={checkout.createdAt}>{f.date(checkout.createdAt)}</time>
          </Detail>
          {merge && (
            <Detail label={t.inventory.colStatus}>
              <Link to={`${base}/history/${encodeURIComponent(merge.id)}`}>{format(t.documents.mergedIn, { n: merge.sequence })}</Link>
            </Detail>
          )}
        </dl>
      </section>

      <DocumentTimeline checkout={checkout} submission={submission} processing={merge ?? undefined} base={base} />

      <section className="section" aria-labelledby="doc-lines">
        <h2 id="doc-lines" className="section-title">
          {t.documents.linesTitle}
        </h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t.documents.colItem}</th>
                <th scope="col" className="num">
                  {t.documents.colPrinted}
                </th>
                <th scope="col" className="num">
                  {t.documents.colMinimum}
                </th>
              </tr>
            </thead>
            <tbody>
              {checkout.lines.map((line) => (
                <tr key={line.itemId}>
                  <th scope="row" className="item-name">
                    {line.name}
                    {line.sku && <code className="muted small"> {line.sku}</code>}
                  </th>
                  <td className="num qty">{f.quantity(line.quantity, line.unit)}</td>
                  <td className="num">{f.number.format(line.minimum)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {submission && (
        <section className="card" aria-labelledby="doc-submitted">
          <h2 id="doc-submitted" className="card__title">
            {t.documents.submittedTitle} <EntryBadge method={submission.entryMethod} />
          </h2>
          {submission.changes.length === 0 ? (
            <p className="muted">{t.documents.noChanges}</p>
          ) : (
            <ul className="change-list">
              {submission.changes.map((change, index) => (
                <li key={index}>
                  <span className="change-list__item">{nameOf(change.itemId)}</span>
                  <span>{describeChange(change, unitOf(change.itemId), t, f)}</span>
                  {source?.outcomes[index] && <span className="change-list__outcome">{describeOutcome(change, source.outcomes[index], unitOf(change.itemId), t, f)}</span>}
                </li>
              ))}
            </ul>
          )}
          {submission.note && <p className="muted">“{submission.note}”</p>}
          <dl className="details">
            <Detail label={t.documents.receivedAt}>
              <time dateTime={submission.receivedAt}>{f.date(submission.receivedAt)}</time>
            </Detail>
            <Detail label={t.documents.fingerprint}>
              <code>{submission.fingerprint}</code>
              <p className="muted small">{t.documents.fingerprintHint}</p>
            </Detail>
          </dl>
          {submission.scan && (
            <>
              <h3 className="card__subtitle">{t.provenance.scanTitle}</h3>
              <ScanDetails scan={submission.scan} lines={checkout.lines} />
            </>
          )}
        </section>
      )}

      {checkout.status !== 'cancelled' && <PrintCard checkout={checkout} workspaceName={workspace.name} />}

      {!readOnly && checkout.status !== 'cancelled' && (
        <div className="button-row">
          {canPrint(checkout) && (
            <Link className={`button ${checkout.status === 'open' ? 'button--primary' : 'button--secondary'}`} to={`${base}/scanner`}>
              <ScanLine aria-hidden="true" />
              {t.documents.scan}
            </Link>
          )}
          <Link className="button button--secondary" to={`${base}/documents/${encodeURIComponent(checkout.documentId)}/transcribe`}>
            <PenLine aria-hidden="true" />
            {t.documents.transcribe}
          </Link>
          {checkout.status === 'submitted' && !inBatch && (
            <button type="button" className="button button--secondary" onClick={addToBatch}>
              {t.documents.addToBatch}
            </button>
          )}
          {checkout.status === 'open' && (
            <button type="button" className="button button--ghost button--danger" onClick={() => setCancelling(true)}>
              <Ban aria-hidden="true" />
              {t.documents.cancel}
            </button>
          )}
        </div>
      )}
      {cancelling && <CancelDialog checkout={checkout} onClose={() => setCancelling(false)} />}
    </div>
  );
}

/** Printable PDF of the checkout, generated on this device when asked for. */
function PrintCard({ checkout, workspaceName }: { checkout: DocumentCheckout; workspaceName: string }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);
  const printable = canPrint(checkout);
  const download = async () => {
    setBusy(true);
    setError(null);
    const result = await documentPdf(checkout, workspaceName);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    savePdf(result.value, checkout);
    toast(format(t.documents.pdfReady, { id: shortId(checkout.documentId) }), 'success');
  };
  return (
    <section className="card" aria-labelledby="doc-print">
      <h2 id="doc-print" className="card__title">
        <Printer aria-hidden="true" />
        {t.documents.downloadPdf}
      </h2>
      {printable ? (
        <>
          <p className="muted">{t.documents.printHint}</p>
          {error && (
            <Notice tone="error" role="alert">
              {f.error(error)}
            </Notice>
          )}
          <div className="button-row">
            <button type="button" className="button button--secondary" onClick={download} disabled={busy} data-testid="download-pdf">
              <Download aria-hidden="true" />
              {busy ? t.documents.preparingPdf : t.documents.downloadPdf}
            </button>
          </div>
        </>
      ) : (
        <Notice tone="warning">{format(t.documents.pdfTooMany, { max: MAX_PRINTABLE_ITEMS })}</Notice>
      )}
    </section>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function BackLink() {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  return (
    <Link className="button button--secondary" to={`${workspacePath(workspace.id)}/documents`}>
      <ArrowLeft aria-hidden="true" />
      {t.documents.back}
    </Link>
  );
}

function CancelDialog({ checkout, onClose }: { checkout: DocumentCheckout; onClose: () => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const submit = async () => {
    const result = await repository.cancelDocument(checkout.documentId);
    toast(result.ok ? t.documents.toastCancelled : f.error(result.error), result.ok ? 'success' : 'error');
    onClose();
  };
  return (
    <Dialog
      title={t.documents.cancelTitle}
      onClose={onClose}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose} data-autofocus>
            {t.documents.keep}
          </button>
          <button type="submit" className="button button--danger-solid">
            {t.documents.cancel}
          </button>
        </>
      }
    >
      <p>{t.documents.cancelBody}</p>
    </Dialog>
  );
}
