// Routes an error from the domain or the storage layer to the form field it
// belongs to, so the message appears next to the input that caused it.

import { parseQuantityInput, validateQuantity } from '@paperloop/core';
import type { AppError } from '../../storage/errors.ts';

export type FieldKey = 'name' | 'sku' | 'unit' | 'initialQuantity' | 'minimum' | 'amount' | 'reason' | 'note';

export function fieldOf(error: AppError): FieldKey | null {
  const [group] = error.code.split('.');
  if (group === 'quantity') {
    const field = error.details?.['field'];
    if (field === 'initialQuantity' || field === 'minimum' || field === 'amount') return field;
    if (field === 'result') return 'amount';
    return null;
  }
  if (error.code === 'stock.insufficient') return 'amount';
  if (group === 'name' || group === 'sku' || group === 'unit' || group === 'reason' || group === 'note') return group;
  return null;
}

/** Parses a quantity field. Returns the number, or the error to show. */
export function readQuantity(text: string, allowZero: boolean): { value: number } | { error: AppError } {
  const value = parseQuantityInput(text);
  // Text that is not a plain number (empty, letters, "1e3") parses to NaN.
  // For a person typing, that is "not a number", not "not finite".
  if (Number.isNaN(value)) return { error: { code: 'quantity.notNumber' } };
  const code = validateQuantity(value, { allowZero });
  return code ? { error: { code } } : { value };
}

/** Focuses the first invalid control in the open dialog after React renders. */
export function focusFirstInvalid() {
  requestAnimationFrame(() => document.querySelector<HTMLElement>('dialog[open] [aria-invalid="true"]')?.focus());
}
