// Language-independent codes. The UI translates them.

export const UNIT_CODES = ['unit', 'box', 'pack', 'pallet', 'bag', 'bottle', 'kg', 'g', 'l', 'ml', 'm'] as const;
export type UnitCode = (typeof UNIT_CODES)[number];
export const isUnitCode = (value: unknown): value is UnitCode =>
  typeof value === 'string' && (UNIT_CODES as readonly string[]).includes(value);

export const ADD_REASONS = ['received', 'returned', 'found', 'correction', 'other'] as const;
export const REMOVE_REASONS = ['issued', 'sold', 'damaged', 'expired', 'lost', 'correction', 'other'] as const;
export type AddReason = (typeof ADD_REASONS)[number];
export type RemoveReason = (typeof REMOVE_REASONS)[number];
export type ReasonCode = AddReason | RemoveReason;
export type Direction = 'add' | 'remove';

export const isReasonFor = (direction: Direction, value: unknown): value is ReasonCode =>
  typeof value === 'string' &&
  ((direction === 'add' ? ADD_REASONS : REMOVE_REASONS) as readonly string[]).includes(value);
