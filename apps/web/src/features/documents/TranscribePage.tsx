import { LIMITS, normalizeText, type CheckoutLine, type DocumentChange, type ItemId } from '@paperloop/core';
import { ArrowLeft, PenLine } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { useDocuments } from '../../storage/queries.ts';
import { useUpdateGuard } from '../../offline/useUpdateGuard.ts';
import { Field } from '../../ui/Field.tsx';
import { Badge, Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { readQuantity } from '../inventory/formErrors.ts';
import { shortId } from './lookup.ts';

interface LineInput {
  withdraw: string;
  add: string;
  name: string;
  minimum: string;
  details: boolean;
}
type LineErrors = Partial<Record<'withdraw' | 'add' | 'name' | 'minimum', AppError>>;

const EMPTY: LineInput = { withdraw: '', add: '', name: '', minimum: '', details: false };

/** Manual transcription of a returned document. Clearly labeled: nothing is scanned. */
export function TranscribePage() {
  const { t, f } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const { workspace } = useWorkspaceView();
  const { documentId } = useParams();
  const documents = useDocuments(workspace.id);
  const checkout = documents?.checkouts.find((c) => c.documentId === documentId);
  const [inputs, setInputs] = useState<Record<string, LineInput>>({});
  const [errors, setErrors] = useState<Record<string, LineErrors>>({});
  const [note, setNote] = useState('');
  const [addToBatch, setAddToBatch] = useState(true);
  const [formError, setFormError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const typed = note.trim() !== '' || Object.values(inputs).some((line) => line.withdraw.trim() || line.add.trim() || line.name.trim() || line.minimum.trim());
  useUpdateGuard(typed, 'transcription');
  const docPath = (id: string) => `${workspacePath(workspace.id)}/documents/${encodeURIComponent(id)}`;

  if (!documents) return <Loading />;
  if (!checkout || checkout.status === 'cancelled') {
    return (
      <div className="page page--narrow">
        <PageHeader eyebrow={workspace.name} title={t.transcribe.title} />
        <Notice tone="error">{checkout ? t.errors.document.cancelled : t.documents.notFound}</Notice>
      </div>
    );
  }
  const already = checkout.status !== 'open';
  const value = (itemId: ItemId) => inputs[itemId] ?? EMPTY;
  const set = (itemId: ItemId, patch: Partial<LineInput>) => setInputs((all) => ({ ...all, [itemId]: { ...(all[itemId] ?? EMPTY), ...patch } }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const changes: DocumentChange[] = [];
    const nextErrors: Record<string, LineErrors> = {};
    for (const line of checkout.lines) {
      const input = value(line.itemId);
      const lineErrors: LineErrors = {};
      for (const kind of ['withdraw', 'add'] as const) {
        if (!input[kind].trim()) continue;
        const read = readQuantity(input[kind], false);
        if ('error' in read) lineErrors[kind] = read.error;
        else changes.push({ kind, itemId: line.itemId, amount: read.value });
      }
      if (input.name.trim()) {
        if (normalizeText(input.name).length > LIMITS.name) lineErrors.name = { code: 'name.tooLong' };
        else changes.push({ kind: 'set', itemId: line.itemId, field: 'name', value: input.name });
      }
      if (input.minimum.trim()) {
        const read = readQuantity(input.minimum, true);
        if ('error' in read) lineErrors.minimum = read.error;
        else changes.push({ kind: 'set', itemId: line.itemId, field: 'minimum', value: read.value });
      }
      if (Object.keys(lineErrors).length > 0) nextErrors[line.itemId] = lineErrors;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#main [aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    const result = await repository.submitDocument(
      workspace.id,
      {
        documentId: checkout.documentId,
        branchId: checkout.branchId,
        workspaceId: checkout.workspaceId,
        baseRevisionId: checkout.baseRevisionId,
        schemaVersion: 1,
        entryMethod: 'manual',
        changes,
        note,
      },
      { addToBatch },
    );
    setBusy(false);
    if (!result.ok) {
      setFormError(result.error);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('#transcribe-error')?.focus());
      return;
    }
    toast(result.value.status === 'duplicate' ? t.transcribe.toastDuplicate : format(t.transcribe.toastRecorded, { id: shortId(checkout.documentId) }));
    navigate(docPath(checkout.documentId));
  };

  return (
    <div className="page page--narrow">
      <PageHeader
        eyebrow={`${workspace.name} · ${shortId(checkout.documentId)}`}
        title={t.transcribe.title}
        actions={
          <Link className="button button--secondary" to={docPath(checkout.documentId)}>
            <ArrowLeft aria-hidden="true" />
            {t.documents.view}
          </Link>
        }
      />
      <p>
        <Badge tone="imported">
          <PenLine aria-hidden="true" className="badge__icon" />
          {t.transcribe.badge}
        </Badge>
      </p>
      <p className="muted">{format(t.transcribe.intro, { id: checkout.documentId })}</p>
      {already && <Notice tone="warning">{t.transcribe.alreadyReceived}</Notice>}
      {formError && (
        <div id="transcribe-error" tabIndex={-1}>
          <Notice tone="error" role="alert">
            {f.error(formError)}
          </Notice>
        </div>
      )}
      <form className="stack" onSubmit={submit} noValidate>
        {checkout.lines.map((line) => (
          <LineForm key={line.itemId} line={line} value={value(line.itemId)} errors={errors[line.itemId] ?? {}} onChange={(patch) => set(line.itemId, patch)} />
        ))}
        <Field label={`${t.transcribe.note} (${t.common.optional})`}>
          {(props) => <input {...props} type="text" value={note} maxLength={LIMITS.note} autoComplete="off" onChange={(e) => setNote(e.target.value)} />}
        </Field>
        <label className="toolbar__check">
          <input type="checkbox" checked={addToBatch} onChange={(e) => setAddToBatch(e.target.checked)} />
          {t.transcribe.addToBatch}
        </label>
        <button type="submit" className="button button--primary" disabled={busy}>
          {t.transcribe.submit}
        </button>
      </form>
    </div>
  );
}

function LineForm({ line, value, errors, onChange }: { line: CheckoutLine; value: LineInput; errors: LineErrors; onChange: (patch: Partial<LineInput>) => void }) {
  const { t, f } = useI18n();
  const message = (key: keyof LineErrors) => (errors[key] ? f.error(errors[key]!) : null);
  return (
    <fieldset className="card transcribe-line" data-item={line.name}>
      <legend className="transcribe-line__title">
        <span>{line.name}</span>
        <span className="muted small">{format(t.transcribe.printed, { qty: f.quantity(line.quantity, line.unit) })}</span>
      </legend>
      <div className="form-row form-row--pair">
        <Field label={`${t.transcribe.withdraw} (${t.units[line.unit].other})`} error={message('withdraw')}>
          {(props) => <input {...props} type="text" inputMode="numeric" autoComplete="off" value={value.withdraw} onChange={(e) => onChange({ withdraw: e.target.value })} />}
        </Field>
        <Field label={`${t.transcribe.add} (${t.units[line.unit].other})`} error={message('add')}>
          {(props) => <input {...props} type="text" inputMode="numeric" autoComplete="off" value={value.add} onChange={(e) => onChange({ add: e.target.value })} />}
        </Field>
      </div>
      <details open={value.details || !!errors.name || !!errors.minimum} onToggle={(e) => onChange({ details: (e.target as HTMLDetailsElement).open })}>
        <summary>{t.transcribe.editDetails}</summary>
        <div className="form-row form-row--pair">
          <Field label={t.transcribe.newName} hint={line.name} error={message('name')}>
            {(props) => <input {...props} type="text" maxLength={LIMITS.name} autoComplete="off" value={value.name} onChange={(e) => onChange({ name: e.target.value })} />}
          </Field>
          <Field label={t.transcribe.newMinimum} hint={f.number.format(line.minimum)} error={message('minimum')}>
            {(props) => <input {...props} type="text" inputMode="numeric" autoComplete="off" value={value.minimum} onChange={(e) => onChange({ minimum: e.target.value })} />}
          </Field>
        </div>
      </details>
    </fieldset>
  );
}
