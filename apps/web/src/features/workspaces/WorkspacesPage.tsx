import { normalizeText, type ItemId, type Operation, type WorkspaceExport } from '@paperloop/core';
import { Archive, ArchiveRestore, Download, FolderPlus, Pencil, Sparkles, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { ids, repository } from '../../storage/client.ts';
import type { WorkspaceRecord } from '../../storage/db.ts';
import type { AppError } from '../../storage/errors.ts';
import { useWorkspaceList, type WorkspaceListEntry } from '../../storage/queries.ts';
import { WORKSPACE_NAME_MAX } from '../../storage/repository.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field } from '../../ui/Field.tsx';
import { Badge, Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { readImportFile } from './transfer.ts';
import { useExportWorkspace } from './useExportWorkspace.ts';

type Pending =
  | { kind: 'rename'; workspace: WorkspaceRecord }
  | { kind: 'archive'; workspace: WorkspaceRecord }
  | { kind: 'delete'; workspace: WorkspaceRecord }
  | { kind: 'importCopy'; data: WorkspaceExport };

export function WorkspacesPage() {
  const { t } = useI18n();
  const list = useWorkspaceList();
  const [pending, setPending] = useState<Pending | null>(null);
  const close = () => setPending(null);

  const active = list?.filter((entry) => !entry.workspace.archived) ?? [];
  const archived = list?.filter((entry) => entry.workspace.archived) ?? [];

  return (
    <div className="page">
      <PageHeader title={t.workspaces.title} description={t.workspaces.intro} />
      <Notice>{t.workspaces.storageNotice}</Notice>

      <div className="grid grid--3">
        <CreateWorkspaceCard />
        <ExampleCard />
        <ImportCard onExists={(data) => setPending({ kind: 'importCopy', data })} />
      </div>

      {!list ? (
        <Loading />
      ) : (
        <>
          <section aria-labelledby="ws-active" className="section">
            <h2 id="ws-active" className="section-title">
              {t.workspaces.active}
            </h2>
            {active.length === 0 ? (
              <p className="empty">{t.workspaces.empty}</p>
            ) : (
              <ul className="workspace-list">
                {active.map((entry) => (
                  <WorkspaceCard key={entry.workspace.id} entry={entry} onAction={setPending} />
                ))}
              </ul>
            )}
          </section>
          {archived.length > 0 && (
            <section aria-labelledby="ws-archived" className="section">
              <h2 id="ws-archived" className="section-title">
                {t.workspaces.archived}
              </h2>
              <ul className="workspace-list">
                {archived.map((entry) => (
                  <WorkspaceCard key={entry.workspace.id} entry={entry} onAction={setPending} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {pending?.kind === 'rename' && <RenameDialog workspace={pending.workspace} onClose={close} />}
      {pending?.kind === 'archive' && <ArchiveDialog workspace={pending.workspace} onClose={close} />}
      {pending?.kind === 'delete' && <DeleteDialog workspace={pending.workspace} onClose={close} />}
      {pending?.kind === 'importCopy' && <ImportCopyDialog data={pending.data} onClose={close} />}
    </div>
  );
}

function CreateWorkspaceCard() {
  const { t, f } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const result = await repository.createWorkspace(name);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setName('');
    setError(null);
    toast(format(t.workspaces.toastCreated, { name: result.value.name }));
    navigate(workspacePath(result.value.id));
  };

  return (
    <section className="card" aria-labelledby="ws-create">
      <h2 id="ws-create" className="card__title">
        <FolderPlus aria-hidden="true" />
        {t.workspaces.createTitle}
      </h2>
      <form onSubmit={submit} noValidate className="stack">
        <Field label={t.workspaces.nameLabel} error={error ? f.error(error) : null}>
          {(props) => (
            <input
              {...props}
              type="text"
              value={name}
              maxLength={WORKSPACE_NAME_MAX}
              placeholder={t.workspaces.namePlaceholder}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <button type="submit" className="button button--primary" disabled={busy}>
          {t.workspaces.createButton}
        </button>
      </form>
    </section>
  );
}

function ExampleCard() {
  const { t, f } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    const itemId: ItemId = ids.item();
    const seed: Operation[] = [
      {
        type: 'item.created',
        item: { id: itemId, name: t.workspaces.exampleItem, sku: 'BOX-001', unit: 'box', minimum: 2 },
        initialQuantity: 10,
      },
    ];
    const result = await repository.createWorkspace(t.workspaces.exampleName, seed);
    setBusy(false);
    if (!result.ok) {
      toast(f.error(result.error), 'error');
      return;
    }
    toast(format(t.workspaces.toastCreated, { name: result.value.name }));
    navigate(workspacePath(result.value.id));
  };

  return (
    <section className="card" aria-labelledby="ws-example">
      <h2 id="ws-example" className="card__title">
        <Sparkles aria-hidden="true" />
        {t.workspaces.exampleTitle}
      </h2>
      <p className="muted">{t.workspaces.exampleBody}</p>
      <button type="button" className="button button--secondary" onClick={create} disabled={busy}>
        {t.workspaces.exampleButton}
      </button>
    </section>
  );
}

function ImportCard({ onExists }: { onExists: (data: WorkspaceExport) => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    const read = await readImportFile(file, f.bytes);
    if (!read.ok) {
      setBusy(false);
      setError(read.error);
      return;
    }
    const result = await repository.importWorkspace(read.value, 'original');
    setBusy(false);
    if (result.ok) {
      toast(format(t.workspaces.toastImported, { name: result.value.name }));
      navigate(workspacePath(result.value.id));
    } else if (result.error.code === 'workspace.exists') {
      onExists(read.value);
    } else {
      setError(result.error);
    }
  };

  return (
    <section className="card" aria-labelledby="ws-import">
      <h2 id="ws-import" className="card__title">
        <Upload aria-hidden="true" />
        {t.workspaces.importTitle}
      </h2>
      <p className="muted">{t.workspaces.importBody}</p>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onFile}
        data-testid="import-file"
      />
      <button type="button" className="button button--secondary" onClick={() => input.current?.click()} disabled={busy}>
        {t.workspaces.importButton}
      </button>
      {error && (
        <Notice tone="error" role="alert">
          {f.error(error)}
        </Notice>
      )}
    </section>
  );
}

function WorkspaceCard({ entry, onAction }: { entry: WorkspaceListEntry; onAction: (p: Pending) => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const exportWorkspace = useExportWorkspace();
  const { workspace, sequence, items } = entry;

  const restore = async () => {
    const result = await repository.setWorkspaceArchived(workspace.id, false);
    toast(result.ok ? t.workspaces.toastRestored : f.error(result.error), result.ok ? 'success' : 'error');
  };

  return (
    <li className="card workspace-card">
      <div className="workspace-card__main">
        <h3 className="workspace-card__name">
          <Link to={workspacePath(workspace.id)}>{workspace.name}</Link>
        </h3>
        <p className="workspace-card__meta">
          <span>{format(t.workspaces.revisions, { n: sequence })}</span>
          <span>{f.count(t.workspaces.items, items)}</span>
          <span>{format(t.workspaces.updated, { date: f.ago(workspace.updatedAt) })}</span>
        </p>
        <p className="workspace-card__badges">
          {workspace.archived === 1 && <Badge tone="archived">{t.workspaces.archivedBadge}</Badge>}
          {workspace.importedFrom && <Badge tone="imported">{t.workspaces.importedBadge}</Badge>}
        </p>
      </div>
      <div className="workspace-card__actions">
        <button type="button" className="button button--ghost" onClick={() => exportWorkspace(workspace.id)}>
          <Download aria-hidden="true" />
          {t.common.export}
        </button>
        {workspace.archived === 0 ? (
          <>
            <button type="button" className="button button--ghost" onClick={() => onAction({ kind: 'rename', workspace })}>
              <Pencil aria-hidden="true" />
              {t.common.rename}
            </button>
            <button type="button" className="button button--ghost" onClick={() => onAction({ kind: 'archive', workspace })}>
              <Archive aria-hidden="true" />
              {t.common.archive}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="button button--ghost" onClick={restore}>
              <ArchiveRestore aria-hidden="true" />
              {t.common.restore}
            </button>
            <button type="button" className="button button--ghost button--danger" onClick={() => onAction({ kind: 'delete', workspace })}>
              <Trash2 aria-hidden="true" />
              {t.workspaces.deleteButton}
            </button>
          </>
        )}
      </div>
    </li>
  );
}

interface NameDialogProps {
  readonly title: string;
  readonly label: string;
  readonly initial: string;
  readonly submitLabel: string;
  readonly intro?: string;
  readonly onSubmit: (name: string) => Promise<AppError | null>;
  readonly onClose: () => void;
}

function NameDialog({ title, label, initial, submitLabel, intro, onSubmit, onClose }: NameDialogProps) {
  const { t, f } = useI18n();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    const failure = await onSubmit(name);
    setBusy(false);
    if (failure) setError(failure);
  };
  return (
    <Dialog
      title={title}
      onClose={onClose}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {submitLabel}
          </button>
        </>
      }
    >
      {intro && <p>{intro}</p>}
      <Field label={label} error={error ? f.error(error) : null}>
        {(props) => (
          <input
            {...props}
            type="text"
            value={name}
            maxLength={WORKSPACE_NAME_MAX}
            autoComplete="off"
            data-autofocus
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
    </Dialog>
  );
}

function RenameDialog({ workspace, onClose }: { workspace: WorkspaceRecord; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  return (
    <NameDialog
      title={t.workspaces.renameTitle}
      label={t.workspaces.nameLabel}
      initial={workspace.name}
      submitLabel={t.common.save}
      onClose={onClose}
      onSubmit={async (name) => {
        const result = await repository.renameWorkspace(workspace.id, name);
        if (!result.ok) return result.error;
        toast(t.workspaces.toastRenamed);
        onClose();
        return null;
      }}
    />
  );
}

function ImportCopyDialog({ data, onClose }: { data: WorkspaceExport; onClose: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const navigate = useNavigate();
  const suggested = `${data.workspace.name} ${t.workspaces.copySuffix}`.slice(0, WORKSPACE_NAME_MAX);
  return (
    <NameDialog
      title={t.workspaces.existsTitle}
      intro={format(t.workspaces.existsBody, { name: data.workspace.name })}
      label={t.workspaces.copyName}
      initial={suggested}
      submitLabel={t.workspaces.importAsCopy}
      onClose={onClose}
      onSubmit={async (name) => {
        const result = await repository.importWorkspace(data, 'copy', name);
        if (!result.ok) return result.error;
        toast(format(t.workspaces.toastImported, { name: result.value.name }));
        onClose();
        navigate(workspacePath(result.value.id));
        return null;
      }}
    />
  );
}

function ArchiveDialog({ workspace, onClose }: { workspace: WorkspaceRecord; onClose: () => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const [error, setError] = useState<AppError | null>(null);
  const submit = async () => {
    const result = await repository.setWorkspaceArchived(workspace.id, true);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(t.workspaces.toastArchived);
    onClose();
  };
  return (
    <Dialog
      title={t.workspaces.archiveTitle}
      onClose={onClose}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose} data-autofocus>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--primary">
            {t.common.archive}
          </button>
        </>
      }
    >
      <p>{format(t.workspaces.archiveBody, { name: workspace.name })}</p>
      {error && (
        <Notice tone="error" role="alert">
          {f.error(error)}
        </Notice>
      )}
    </Dialog>
  );
}

function DeleteDialog({ workspace, onClose }: { workspace: WorkspaceRecord; onClose: () => void }) {
  const { t, f } = useI18n();
  const toast = useToast();
  const exportWorkspace = useExportWorkspace();
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<AppError | null>(null);
  // The repository checks the name again inside the deletion transaction.
  const matches = normalizeText(confirm) === workspace.name;
  const submit = async () => {
    if (!matches) {
      setError({ code: 'workspace.confirmMismatch' });
      return;
    }
    const result = await repository.deleteWorkspace(workspace.id, confirm);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    toast(t.workspaces.toastDeleted);
    onClose();
  };
  return (
    <Dialog
      title={t.workspaces.deleteTitle}
      onClose={onClose}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--danger-solid" disabled={!matches} aria-disabled={!matches}>
            {t.workspaces.deleteButton}
          </button>
        </>
      }
    >
      <Notice tone="error">
        <p className="notice__title">{t.workspaces.deleteWarning}</p>
        <p>{format(t.workspaces.deleteBody, { name: workspace.name })}</p>
      </Notice>
      <button type="button" className="button button--secondary" onClick={() => exportWorkspace(workspace.id)}>
        <Download aria-hidden="true" />
        {t.workspaces.deleteExport}
      </button>
      <Field label={t.workspaces.deleteConfirm} hint={workspace.name} error={error ? f.error(error) : null}>
        {(props) => (
          <input {...props} type="text" value={confirm} autoComplete="off" data-autofocus onChange={(event) => setConfirm(event.target.value)} />
        )}
      </Field>
    </Dialog>
  );
}
