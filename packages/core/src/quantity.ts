// Inventory quantities are whole, non-negative, safe integers. The upper
// bound keeps every sum of two quantities far below Number.MAX_SAFE_INTEGER.

export const MAX_QUANTITY = 1_000_000_000_000;

export type QuantityErrorCode =
  | 'quantity.notNumber'
  | 'quantity.notFinite'
  | 'quantity.notInteger'
  | 'quantity.negative'
  | 'quantity.zero'
  | 'quantity.tooLarge';

/** Returns null when the value is a valid quantity, otherwise an error code. */
export function validateQuantity(value: unknown, options: { allowZero: boolean }): QuantityErrorCode | null {
  if (typeof value !== 'number') return 'quantity.notNumber';
  if (!Number.isFinite(value)) return 'quantity.notFinite';
  if (!Number.isInteger(value)) return 'quantity.notInteger';
  if (value < 0) return 'quantity.negative';
  // -0 is treated as 0 (callers normalize it with `+ 0` before storing).
  if (value === 0 && !options.allowZero) return 'quantity.zero';
  if (!Number.isSafeInteger(value) || value > MAX_QUANTITY) return 'quantity.tooLarge';
  return null;
}

/**
 * Parses user text into a number for validation. Accepts plain digits only
 * (no thousands separators, signs, exponents, or decimals are coerced).
 */
export function parseQuantityInput(text: string): number {
  const trimmed = text.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);
  // Signed or decimal input is parsed only so validation can name the problem
  // (negative, not an integer). Anything else, including exponents, is NaN.
  if (/^-\d+$/.test(trimmed)) return Number(trimmed);
  if (/^-?\d+[.,]\d+$/.test(trimmed)) {
    const value = Number(trimmed.replace(',', '.'));
    // "1,000" and "1.000" are thousands in some locales and 1 in others.
    // A separator that would yield a whole number is ambiguous: never guess.
    return Number.isInteger(value) ? Number.NaN : value;
  }
  return Number.NaN;
}
