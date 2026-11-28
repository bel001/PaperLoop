import { isItemId, type ItemId } from './ids.ts';
import { validateQuantity, type QuantityErrorCode } from './quantity.ts';
import { aggregateEffects, effectsKey, type MergeAppliedOperation } from './provenance.ts';
import { err, ok, type Result } from './result.ts';
import { isReasonFor, isUnitCode, type Direction, type ReasonCode, type UnitCode } from './units.ts';

export const LIMITS = { name: 120, sku: 64, note: 280 } as const;

export interface Item {
  readonly id: ItemId;
  readonly name: string;
  readonly sku: string;
  readonly unit: UnitCode;
  readonly quantity: number;
  /** Low-stock threshold. 0 disables the warning. */
  readonly minimum: number;
  readonly archived: boolean;
}

export interface InventoryState {
  /** Items keyed by ItemId. Never mutated: every operation returns a new state. */
  readonly items: Readonly<Record<string, Item>>;
}

export const EMPTY_STATE: InventoryState = Object.freeze({ items: Object.freeze({}) });

export interface ItemDraft {
  readonly id: ItemId;
  readonly name: string;
  readonly sku: string;
  readonly unit: UnitCode;
  readonly minimum: number;
}

export interface ItemChanges {
  readonly name?: string;
  readonly sku?: string;
  readonly unit?: UnitCode;
  readonly minimum?: number;
}

export type Operation =
  | { readonly type: 'workspace.initialized' }
  | { readonly type: 'item.created'; readonly item: ItemDraft; readonly initialQuantity: number }
  | { readonly type: 'item.updated'; readonly itemId: ItemId; readonly changes: ItemChanges }
  | {
      readonly type: 'stock.adjusted';
      readonly itemId: ItemId;
      readonly direction: Direction;
      readonly amount: number;
      readonly reason: ReasonCode;
      readonly note: string;
    }
  | { readonly type: 'item.archived'; readonly itemId: ItemId }
  | { readonly type: 'item.restored'; readonly itemId: ItemId }
  | MergeAppliedOperation;

export type OperationType = Operation['type'];

export type DomainErrorCode =
  | QuantityErrorCode
  | 'item.notFound'
  | 'item.duplicateId'
  | 'item.invalidId'
  | 'item.archived'
  | 'item.notArchived'
  | 'name.empty'
  | 'name.tooLong'
  | 'sku.tooLong'
  | 'note.tooLong'
  | 'unit.invalid'
  | 'unit.changeWithStock'
  | 'reason.invalid'
  | 'stock.insufficient'
  | 'changes.empty'
  | 'operation.invalid';

export interface DomainError {
  readonly code: DomainErrorCode;
  /** Optional numbers or identifiers that the UI can interpolate. */
  readonly details?: Readonly<Record<string, string | number>>;
}

const fail = (code: DomainErrorCode, details?: Record<string, string | number>): Result<never, DomainError> =>
  err(details ? { code, details } : { code });

/** Trims and collapses internal whitespace. */
export const normalizeText = (value: string): string => value.trim().replace(/\s+/g, ' ');

function checkName(name: string): DomainErrorCode | null {
  const normalized = normalizeText(name);
  if (normalized.length === 0) return 'name.empty';
  if (normalized.length > LIMITS.name) return 'name.tooLong';
  return null;
}

function checkSku(sku: string): DomainErrorCode | null {
  return normalizeText(sku).length > LIMITS.sku ? 'sku.tooLong' : null;
}

const withItem = (state: InventoryState, item: Item): InventoryState => ({
  items: { ...state.items, [item.id]: item },
});

/**
 * Applies one operation to a state. Pure and deterministic: the input state is
 * never modified, and an invalid operation returns an error instead.
 */
export function applyOperation(state: InventoryState, operation: Operation): Result<InventoryState, DomainError> {
  switch (operation.type) {
    case 'workspace.initialized':
      return Object.keys(state.items).length === 0 ? ok(state) : fail('operation.invalid');

    case 'item.created': {
      const { item, initialQuantity } = operation;
      if (!isItemId(item.id)) return fail('item.invalidId');
      if (state.items[item.id]) return fail('item.duplicateId');
      const nameError = checkName(item.name);
      if (nameError) return fail(nameError);
      const skuError = checkSku(item.sku);
      if (skuError) return fail(skuError);
      if (!isUnitCode(item.unit)) return fail('unit.invalid');
      const quantityError = validateQuantity(initialQuantity, { allowZero: true });
      if (quantityError) return fail(quantityError, { field: 'initialQuantity' });
      const minimumError = validateQuantity(item.minimum, { allowZero: true });
      if (minimumError) return fail(minimumError, { field: 'minimum' });
      return ok(
        withItem(state, {
          id: item.id,
          name: normalizeText(item.name),
          sku: normalizeText(item.sku),
          unit: item.unit,
          quantity: initialQuantity + 0,
          minimum: item.minimum + 0,
          archived: false,
        }),
      );
    }

    case 'item.updated': {
      const current = state.items[operation.itemId];
      if (!current) return fail('item.notFound');
      const { changes } = operation;
      if (changes.name === undefined && changes.sku === undefined && changes.unit === undefined && changes.minimum === undefined) {
        return fail('changes.empty');
      }
      if (changes.name !== undefined) {
        const nameError = checkName(changes.name);
        if (nameError) return fail(nameError);
      }
      if (changes.sku !== undefined) {
        const skuError = checkSku(changes.sku);
        if (skuError) return fail(skuError);
      }
      if (changes.unit !== undefined) {
        if (!isUnitCode(changes.unit)) return fail('unit.invalid');
        // Re-labeling stock with another unit would silently change its meaning.
        if (changes.unit !== current.unit && current.quantity > 0) return fail('unit.changeWithStock');
      }
      if (changes.minimum !== undefined) {
        const minimumError = validateQuantity(changes.minimum, { allowZero: true });
        if (minimumError) return fail(minimumError, { field: 'minimum' });
      }
      return ok(
        withItem(state, {
          ...current,
          name: changes.name === undefined ? current.name : normalizeText(changes.name),
          sku: changes.sku === undefined ? current.sku : normalizeText(changes.sku),
          unit: changes.unit ?? current.unit,
          minimum: changes.minimum === undefined ? current.minimum : changes.minimum + 0,
        }),
      );
    }

    case 'stock.adjusted': {
      const current = state.items[operation.itemId];
      if (!current) return fail('item.notFound');
      if (current.archived) return fail('item.archived');
      if (operation.direction !== 'add' && operation.direction !== 'remove') return fail('operation.invalid');
      const amountError = validateQuantity(operation.amount, { allowZero: false });
      if (amountError) return fail(amountError, { field: 'amount' });
      if (!isReasonFor(operation.direction, operation.reason)) return fail('reason.invalid');
      if (normalizeText(operation.note).length > LIMITS.note) return fail('note.tooLong');
      const next = operation.direction === 'add' ? current.quantity + operation.amount : current.quantity - operation.amount;
      if (next < 0) return fail('stock.insufficient', { available: current.quantity, requested: operation.amount });
      if (validateQuantity(next, { allowZero: true })) return fail('quantity.tooLarge', { field: 'result' });
      return ok(withItem(state, { ...current, quantity: next }));
    }

    case 'item.archived': {
      const current = state.items[operation.itemId];
      if (!current) return fail('item.notFound');
      if (current.archived) return fail('item.archived');
      return ok(withItem(state, { ...current, archived: true }));
    }

    case 'item.restored': {
      const current = state.items[operation.itemId];
      if (!current) return fail('item.notFound');
      if (!current.archived) return fail('item.notArchived');
      return ok(withItem(state, { ...current, archived: false }));
    }
    case 'merge.applied':
      return applyMerge(state, operation);

    default:
      return fail('operation.invalid');
  }
}

/**
 * Applies a confirmed merge. The operation must be self-consistent (its
 * effects equal the aggregated outcomes of its sources) and the effects must
 * be valid on this state: items exist and are active, withdrawals fit the
 * current stock before any addition is counted, and results stay in bounds.
 */
function applyMerge(state: InventoryState, operation: MergeAppliedOperation): Result<InventoryState, DomainError> {
  const aggregated = aggregateEffects(operation.sources);
  if (!aggregated.ok || effectsKey(aggregated.value) !== effectsKey(operation.effects)) return fail('operation.invalid');
  let next = state;
  for (const effect of operation.effects) {
    const current = next.items[effect.itemId];
    if (!current) return fail('item.notFound');
    if (current.archived) return fail('item.archived');
    if (effect.withdrawn > current.quantity) {
      return fail('stock.insufficient', { available: current.quantity, requested: effect.withdrawn });
    }
    const quantity = current.quantity - effect.withdrawn + effect.added;
    if (validateQuantity(quantity, { allowZero: true })) return fail('quantity.tooLarge', { field: 'result' });
    let name = current.name;
    if (effect.set.name !== undefined) {
      const nameError = checkName(effect.set.name);
      if (nameError) return fail(nameError);
      name = normalizeText(effect.set.name);
    }
    let minimum = current.minimum;
    if (effect.set.minimum !== undefined) {
      const minimumError = validateQuantity(effect.set.minimum, { allowZero: true });
      if (minimumError) return fail(minimumError, { field: 'minimum' });
      minimum = effect.set.minimum + 0;
    }
    next = withItem(next, { ...current, quantity, name, minimum });
  }
  return ok(next);
}

/** Items sorted by name (locale-independent code-point order) for stable output. */
export const listItems = (state: InventoryState): Item[] =>
  Object.values(state.items).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1));
