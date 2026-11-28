import {
  ADD_REASONS,
  LIMITS,
  REMOVE_REASONS,
  type Direction,
  type ItemId,
  type ReasonCode,
  type RevisionId,
} from '@paperloop/core';
import { ArrowRight, Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { useWorkspaceView } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import type { AppError } from '../../storage/errors.ts';
import { Dialog } from '../../ui/Dialog.tsx';
import { Field } from '../../ui/Field.tsx';
import { Notice } from '../../ui/Page.tsx';
import { useToast } from '../../ui/Toasts.tsx';
import { fieldOf, focusFirstInvalid, readQuantity, type FieldKey } from './formErrors.ts';

interface AdjustDialogProps {
  readonly itemId: ItemId;
  readonly direction: Direction;
  readonly onClose: () => void;
}

const defaultReason = (direction: Direction): ReasonCode => (direction === 'add' ? 'received' : 'issued');

/** Adds or removes stock with a reason. The domain has the final word on validity. */
export function AdjustDialog({ itemId, direction: initialDirection, onClose }: AdjustDialogProps) {
  const { t, f } = useI18n();
  const toast = useToast();
  const { workspace, current } = useWorkspaceView();
  const item = current.state.items[itemId];
  const directionName = useId();

  const [direction, setDirection] = useState<Direction>(initialDirection);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState<ReasonCode>(defaultReason(initialDirection));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Partial<Record<FieldKey, AppError>>>({});
  const [formError, setFormError] = useState<AppError | null>(null);
  const [busy, setBusy] = useState(false);
  const [base, setBase] = useState<RevisionId | null>(current.id);

  if (!item) {
    return (
      <Dialog
        title={t.adjust.title}
        onClose={onClose}
        size="sm"
        footer={
          <button type="button" className="button button--secondary" onClick={onClose}>
            {t.common.close}
          </button>
        }
      >
        <Notice tone="error" role="alert">
          {t.errors.item.notFound}
        </Notice>
      </Dialog>
    );
  }

  const reasons = direction === 'add' ? ADD_REASONS : REMOVE_REASONS;
  const parsed = amount.trim() ? readQuantity(amount, false) : null;
  const delta = parsed && 'value' in parsed ? parsed.value : null;
  const after = delta === null ? null : direction === 'add' ? item.quantity + delta : item.quantity - delta;

  const changeDirection = (next: Direction) => {
    setDirection(next);
    setReason(defaultReason(next));
    setErrors({});
  };

  const submit = async () => {
    setFormError(null);
    const read = readQuantity(amount, false);
    if ('error' in read) {
      setErrors({ amount: read.error });
      focusFirstInvalid();
      return;
    }
    setErrors({});
    setBusy(true);
    const result = await repository.commitOperation(workspace.id, base ?? current.id, {
      type: 'stock.adjusted',
      itemId,
      direction,
      amount: read.value,
      reason,
      note,
    });
    setBusy(false);
    if (result.ok) {
      const parent = current.state.items;
      const change = f.operation(result.value.operation, parent, result.value.state.items);
      toast(format(t.adjust.toast, { change, n: result.value.sequence }));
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

  const message = (key: FieldKey) => {
    const error = errors[key];
    return error ? f.error(error) : null;
  };

  return (
    <Dialog
      title={t.adjust.title}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="button button--secondary" onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className="button button--primary" disabled={busy}>
            {direction === 'add' ? t.adjust.submitAdd : t.adjust.submitRemove}
          </button>
        </>
      }
    >
      {formError && (
        <Notice tone="error" role="alert">
          {f.error(formError)}
        </Notice>
      )}
      <p className="adjust__item">
        <span className="muted">{t.adjust.item}</span>
        <strong>{item.name}</strong>
        {item.sku && <code>{item.sku}</code>}
      </p>

      <fieldset className="segmented">
        <legend>{t.adjust.direction}</legend>
        {(['add', 'remove'] as const).map((value) => (
          <label key={value} className="segmented__option">
            <input type="radio" name={directionName} value={value} checked={direction === value} onChange={() => changeDirection(value)} />
            <span>
              {value === 'add' ? <Plus aria-hidden="true" /> : <Minus aria-hidden="true" />}
              {value === 'add' ? t.adjust.add : t.adjust.remove}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="form-row">
        <Field label={`${t.adjust.amount} (${t.units[item.unit].other})`} hint={t.adjust.amountHint} error={message('amount')}>
          {(props) => (
            <input
              {...props}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              data-autofocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          )}
        </Field>
        <Field label={t.adjust.reason} error={message('reason')}>
          {(props) => (
            <select {...props} value={reason} onChange={(e) => setReason(e.target.value as ReasonCode)}>
              {reasons.map((code) => (
                <option key={code} value={code}>
                  {t.reasons[code]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <Field label={`${t.adjust.note} (${t.common.optional})`} error={message('note')}>
        {(props) => (
          <input
            {...props}
            type="text"
            value={note}
            maxLength={LIMITS.note}
            placeholder={t.adjust.notePlaceholder}
            autoComplete="off"
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>

      <div className="preview" aria-live="polite">
        <div>
          <span className="preview__label">{t.adjust.current}</span>
          <span className="preview__value" data-testid="adjust-now">
            {f.quantity(item.quantity, item.unit)}
          </span>
        </div>
        <ArrowRight aria-hidden="true" />
        <div>
          <span className="preview__label">{t.adjust.after}</span>
          <span className={`preview__value${after !== null && after < 0 ? ' preview__value--invalid' : ''}`} data-testid="adjust-after">
            {after === null ? '—' : after < 0 ? t.adjust.notEnough : f.quantity(after, item.unit)}
          </span>
        </div>
      </div>
    </Dialog>
  );
}
