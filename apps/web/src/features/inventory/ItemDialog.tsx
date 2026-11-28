import { LIMITS, normalizeText, UNIT_CODES, type Item, type ItemChanges, type ItemId, type Operation, type RevisionId, type UnitCode } from '@paperloop/core';
import { Archive } from 'lucide-react';
import { useState } from 'react';
import { useWorkspaceView } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { ids, repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field } from '../../ui/Field.tsx';
import { Notice } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { fieldOf, focusFirstInvalid, readQuantity, type FieldKey } from './formErrors.ts';

type Errors = Partial<Record<FieldKey, AppError>>;

interface ItemDialogProps {
  /** Omit to create a new item. */
  readonly itemId?: ItemId;
  readonly onClose: () => void;
}

export function ItemDialog({ itemId, onClose }: ItemDialogProps) {
  const { t, f } = useI18n();
  const toast = useToast();
  const { workspace, current } = useWorkspaceView();
  const item: Item | undefined = itemId ? current.state.items[itemId] : undefined;
  const editing = itemId !== undefined;

  const [name, setName] = useState(item?.name ?? '');
  const [sku, setSku] = useState(item?.sku ?? '');
  const [unit, setUnit] = useState<UnitCode>(item?.unit ?? 'unit');
  const [initialQuantity, setInitialQuantity] = useState('0');
  const [minimum, setMinimum] = useState(String(item?.minimum ?? 0));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  // The revision this form was opened on. A change from another tab makes
  // the next save stale; after that the user saves on top of what they see.
  const [base, setBase] = useState<RevisionId | null>(current.id);

  if (editing && !item) {
    return (
      <Dialog title={t.itemForm.editTitle} onClose={onClose} size="sm" footer={<CloseButton onClose={onClose} />}>
        <Notice tone="error" role="alert">
          {t.errors.item.notFound}
        </Notice>
      </Dialog>
    );
  }

  const commit = async (operation: Operation, message: (name: string, n: number) => string) => {
    setBusy(true);
    const result = await repository.commitOperation(workspace.id, base ?? current.id, operation);
    setBusy(false);
    if (result.ok) {
      const saved = 'item' in operation ? operation.item.id : 'itemId' in operation ? operation.itemId : null;
      const savedName = saved ? (result.value.state.items[saved]?.name ?? '') : '';
      toast(message(savedName, result.value.sequence));
      onClose();
      return;
    }
    const field = fieldOf(result.error);
    if (field) {
      setErrors({ [field]: result.error });
      focusFirstInvalid();
    } else {
      setFormError(result.error);
    }
    if (result.error.code === 'revision.stale') setBase(null);
  };

  const submit = async () => {
    setFormError(null);
    const next: Errors = {};
    if (!normalizeText(name)) next.name = { code: 'name.empty' };
    const min = readQuantity(minimum, true);
    if ('error' in min) next.minimum = min.error;
    const initial = readQuantity(initialQuantity, true);
    if (!editing && 'error' in initial) next.initialQuantity = initial.error;
    setErrors(next);
    if (Object.keys(next).length > 0 || 'error' in min) {
      focusFirstInvalid();
      return;
    }

    if (!item) {
      if ('error' in initial) return;
      await commit(
        { type: 'item.created', item: { id: ids.item(), name, sku, unit, minimum: min.value }, initialQuantity: initial.value },
        (savedName, n) => format(t.itemForm.toastCreated, { name: savedName, n }),
      );
      return;
    }

    const changes: { -readonly [K in keyof ItemChanges]: ItemChanges[K] } = {};
    if (normalizeText(name) !== item.name) changes.name = name;
    if (normalizeText(sku) !== item.sku) changes.sku = sku;
    if (unit !== item.unit) changes.unit = unit;
    if (min.value !== item.minimum) changes.minimum = min.value;
    if (Object.keys(changes).length === 0) {
      setFormError({ code: 'changes.empty' });
      return;
    }
    await commit({ type: 'item.updated', itemId: item.id, changes }, (savedName, n) =>
      format(t.itemForm.toastUpdated, { name: savedName, n }),
    );
  };

  const archive = async () => {
    if (!item) return;
    setFormError(null);
    await commit({ type: 'item.archived', itemId: item.id }, (savedName, n) => format(t.itemForm.toastArchived, { name: savedName, n }));
  };

  const message = (key: FieldKey) => {
    const error = errors[key];
    return error ? f.error(error) : null;
  };
  const unitLocked = item !== undefined && item.quantity > 0;

  return (
    <Dialog
      title={editing ? t.itemForm.editTitle : t.itemForm.createTitle}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          {item && !item.archived && (
            <button type="button" className="button button--ghost button--danger dialog__footer-start" onClick={archive} disabled={busy}>
              <Archive aria-hidden="true" />
              {t.itemForm.archiveItem}
            </button>
          )}
          <button type="button" className="button button--secondary" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {editing ? t.itemForm.submitEdit : t.itemForm.submitCreate}
          </button>
        </>
      }
    >
      {formError && (
        <Notice tone="error" role="alert">
          {f.error(formError)}
        </Notice>
      )}
      <Field label={t.itemForm.name} error={message('name')}>
        {(props) => (
          <input {...props} type="text" value={name} maxLength={LIMITS.name} autoComplete="off" data-autofocus onChange={(e) => setName(e.target.value)} />
        )}
      </Field>
      <div className="form-row">
        <Field label={`${t.itemForm.sku} (${t.common.optional})`} error={message('sku')}>
          {(props) => (
            <input {...props} type="text" value={sku} maxLength={LIMITS.sku} autoComplete="off" spellCheck={false} onChange={(e) => setSku(e.target.value)} />
          )}
        </Field>
        <Field label={t.itemForm.unit} hint={unitLocked ? t.itemForm.unitLocked : undefined} error={message('unit')}>
          {(props) => (
            <select {...props} value={unit} disabled={unitLocked} onChange={(e) => setUnit(e.target.value as UnitCode)}>
              {UNIT_CODES.map((code) => (
                <option key={code} value={code}>
                  {t.units[code].label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <div className="form-row">
        {!editing && (
          <Field label={t.itemForm.initialQuantity} hint={t.itemForm.quantityHint} error={message('initialQuantity')}>
            {(props) => (
              <input
                {...props}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={initialQuantity}
                onChange={(e) => setInitialQuantity(e.target.value)}
              />
            )}
          </Field>
        )}
        <Field label={t.itemForm.minimum} hint={t.itemForm.minimumHint} error={message('minimum')}>
          {(props) => (
            <input {...props} type="text" inputMode="numeric" autoComplete="off" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
          )}
        </Field>
      </div>
      {item && !item.archived && <p className="muted small">{t.itemForm.archiveHint}</p>}
    </Dialog>
  );
}

function CloseButton({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return (
    <button type="button" className="button button--secondary" onClick={onClose}>
      {t.common.close}
    </button>
  );
}
