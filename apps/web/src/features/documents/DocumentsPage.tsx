import { listItems, type DocumentCheckout, type DocumentLocale, type ItemId } from '@paperloop/core';
import { FilePlus2, FileText, PenLine, ScanLine } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { useDocuments } from '../../storage/queries.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field } from '../../ui/Field.tsx';
import { Badge, Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { findDocument, shortId } from './lookup.ts';
import { DocumentId, DocumentStatusBadge } from './shared.tsx';

export function DocumentsPage() {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const documents = useDocuments(workspace.id);
  const [creating, setCreating] = useState(false);
  const readOnly = workspace.archived === 1;

  const groups: { title: string; list: DocumentCheckout[] }[] = documents
    ? [
        { title: t.documents.groupSubmitted, list: documents.checkouts.filter((c) => c.status === 'submitted') },
        { title: t.documents.groupOpen, list: documents.checkouts.filter((c) => c.status === 'open') },
        { title: t.documents.groupProcessed, list: documents.checkouts.filter((c) => c.status === 'merged' || c.status === 'rejected') },
        { title: t.documents.groupCancelled, list: documents.checkouts.filter((c) => c.status === 'cancelled') },
      ]
    : [];

  return (
    <div className="page">
      <PageHeader
        eyebrow={workspace.name}
        title={t.documents.title}
        description={t.documents.intro}
        actions={
          !readOnly && (
            <>
              <Link className="button button--secondary" to={`${workspacePath(workspace.id)}/scanner`}>
                <ScanLine aria-hidden="true" />
                {t.documents.scan}
              </Link>
              <button type="button" className="button button--primary" onClick={() => setCreating(true)}>
                <FilePlus2 aria-hidden="true" />
                {t.documents.newDocument}
              </button>
            </>
          )
        }
      />
      {readOnly && <Notice tone="warning">{t.workspaces.archivedNotice}</Notice>}
      <Notice>{t.documents.printNotice}</Notice>

      {!documents ? (
        <Loading />
      ) : (
        <>
          {!readOnly && <ReceiveCard checkouts={documents.checkouts} />}
          {documents.checkouts.length === 0 ? (
            <p className="empty">{t.documents.empty}</p>
          ) : (
            groups
              .filter((g) => g.list.length > 0)
              .map((group) => (
                <section key={group.title} className="section" aria-label={group.title}>
                  <h2 className="section-title">
                    {group.title} <span className="muted small">({group.list.length})</span>
                  </h2>
                  <ul className="doc-list">
                    {group.list.map((checkout) => (
                      <DocumentCard key={checkout.documentId} checkout={checkout} inBatch={documents.draft?.documentIds.includes(checkout.documentId) ?? false} readOnly={readOnly} />
                    ))}
                  </ul>
                </section>
              ))
          )}
        </>
      )}
      {creating && <CreateDocumentDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function DocumentCard({ checkout, inBatch, readOnly }: { checkout: DocumentCheckout; inBatch: boolean; readOnly: boolean }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const { workspace } = useWorkspaceView();
  const base = workspacePath(workspace.id);
  const addToBatch = async () => {
    const result = await repository.addToBatch(workspace.id, [checkout.documentId]);
    toast(result.ok ? t.documents.toastAddedToBatch : f.error(result.error), result.ok ? 'success' : 'error');
  };
  return (
    <li className="card doc-card" data-document={checkout.documentId}>
      <div className="doc-card__head">
        <FileText aria-hidden="true" className="doc-card__icon" />
        <h3 className="doc-card__title">
          <Link to={`${base}/documents/${encodeURIComponent(checkout.documentId)}`} aria-label={`${t.documents.view}: ${checkout.documentId}`}>
            <DocumentId id={checkout.documentId} />
          </Link>
        </h3>
        <DocumentStatusBadge status={checkout.status} />
        {inBatch && <Badge tone="current">{t.documents.inBatch}</Badge>}
      </div>
      <p className="doc-card__meta">
        <span>{format(t.history.revision, { n: checkout.baseSequence })}</span>
        <span>{f.count(t.documents.items, checkout.lines.length)}</span>
        <span>{checkout.locale.toUpperCase()}</span>
        <span>{f.ago(checkout.createdAt)}</span>
      </p>
      <p className="doc-card__items small">{checkout.lines.map((l) => l.name).join(' · ')}</p>
      {!readOnly && (checkout.status === 'open' || (checkout.status === 'submitted' && !inBatch)) && (
        <div className="doc-card__actions">
          {checkout.status === 'open' && (
            <Link className="button button--secondary" to={`${base}/documents/${encodeURIComponent(checkout.documentId)}/transcribe`}>
              <PenLine aria-hidden="true" />
              {t.documents.transcribe}
            </Link>
          )}
          {checkout.status === 'submitted' && !inBatch && (
            <button type="button" className="button button--secondary" onClick={addToBatch}>
              {t.documents.addToBatch}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

/** Intake by the ID written on the returned paper. */
function ReceiveCard({ checkouts }: { checkouts: readonly DocumentCheckout[] }) {
  const { t, f } = useI18n();
  const { workspace } = useWorkspaceView();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState<AppError | null>(null);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const found = findDocument(checkouts, value);
    if (!found) {
      setError({ code: 'document.unknown' });
      return;
    }
    if (found.status === 'cancelled') {
      setError({ code: 'document.cancelled' });
      return;
    }
    navigate(`${workspacePath(workspace.id)}/documents/${encodeURIComponent(found.documentId)}/transcribe`);
  };
  return (
    <section className="card" aria-labelledby="doc-receive">
      <h2 id="doc-receive" className="card__title">
        <PenLine aria-hidden="true" />
        {t.documents.receiveTitle}
      </h2>
      <p className="muted">{t.documents.receiveBody}</p>
      <form className="inline-form" onSubmit={submit} noValidate>
        <Field label={t.documents.receiveLabel} error={error ? f.error(error) : null}>
          {(props) => (
            <input
              {...props}
              type="text"
              value={value}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              placeholder="doc_…"
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
            />
          )}
        </Field>
        <button type="submit" className="button button--secondary">
          {t.documents.receiveButton}
        </button>
      </form>
    </section>
  );
}

function CreateDocumentDialog({ onClose }: { onClose: () => void }) {
  const { t, f, locale } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { workspace, current } = useWorkspaceView();
  const items = listItems(current.state).filter((item) => !item.archived);
  const [selected, setSelected] = useState<ItemId[]>(items.map((i) => i.id));
  const [docLocale, setDocLocale] = useState<DocumentLocale>(locale);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const groupId = useId();
  // The base is the revision the dialog was opened on, even if another tab moves on.
  const [base] = useState(current);

  const toggle = (id: ItemId) => setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const submit = async () => {
    setBusy(true);
    const ordered = items.filter((i) => selected.includes(i.id)).map((i) => i.id);
    const result = await repository.createDocumentCheckout({ workspaceId: workspace.id, baseRevisionId: base.id, itemIds: ordered, locale: docLocale });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(format(t.documents.toastCreated, { id: shortId(result.value.documentId), n: result.value.baseSequence }));
    onClose();
    navigate(`${workspacePath(workspace.id)}/documents/${encodeURIComponent(result.value.documentId)}`);
  };

  return (
    <Dialog
      title={t.documents.createTitle}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--primary" disabled={busy || selected.length === 0}>
            {t.documents.create}
          </button>
        </>
      }
    >
      <p>{format(t.documents.createIntro, { n: base.sequence })}</p>
      {error && (
        <Notice tone="error" role="alert">
          {f.error(error)}
        </Notice>
      )}
      <fieldset className="checklist" aria-describedby={`${groupId}-hint`}>
        <legend>{t.documents.chooseItems}</legend>
        {items.length === 0 ? (
          <p className="muted">{t.inventory.emptyAll}</p>
        ) : (
          <>
            <label className="checklist__row checklist__row--all">
              <input
                type="checkbox"
                checked={selected.length === items.length}
                onChange={(e) => setSelected(e.target.checked ? items.map((i) => i.id) : [])}
                data-autofocus
              />
              <span>{t.documents.selectAll}</span>
            </label>
            {items.map((item) => (
              <label key={item.id} className="checklist__row">
                <input type="checkbox" checked={selected.includes(item.id)} onChange={() => toggle(item.id)} />
                <span className="checklist__name">{item.name}</span>
                <span className="muted small">{f.quantity(item.quantity, item.unit)}</span>
              </label>
            ))}
          </>
        )}
        <p id={`${groupId}-hint`} className="sr-only">
          {f.count(t.documents.items, selected.length)}
        </p>
      </fieldset>
      <Field label={t.documents.language} hint={t.documents.languageHint}>
        {(props) => (
          <select {...props} value={docLocale} onChange={(e) => setDocLocale(e.target.value as DocumentLocale)}>
            <option value="en" lang="en">
              English
            </option>
            <option value="es" lang="es">
              Español
            </option>
          </select>
        )}
      </Field>
    </Dialog>
  );
}
