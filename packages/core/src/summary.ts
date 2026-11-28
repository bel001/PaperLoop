import { listItems, type InventoryState, type Item } from './inventory.ts';
import { UNIT_CODES, type UnitCode } from './units.ts';

export interface UnitTotal {
  readonly unit: UnitCode;
  readonly quantity: number;
  readonly items: number;
}

export interface InventorySummary {
  readonly activeItems: number;
  readonly archivedItems: number;
  /** One total per unit. Quantities in different units are never added together. */
  readonly totalsByUnit: readonly UnitTotal[];
  readonly lowStock: readonly Item[];
  readonly outOfStock: readonly Item[];
}

export const isLowStock = (item: Item): boolean => !item.archived && item.minimum > 0 && item.quantity <= item.minimum;

export function summarize(state: InventoryState): InventorySummary {
  const items = listItems(state);
  const active = items.filter((item) => !item.archived);
  const totals = new Map<UnitCode, { quantity: number; items: number }>();
  for (const item of active) {
    const entry = totals.get(item.unit) ?? { quantity: 0, items: 0 };
    totals.set(item.unit, { quantity: entry.quantity + item.quantity, items: entry.items + 1 });
  }
  return {
    activeItems: active.length,
    archivedItems: items.length - active.length,
    totalsByUnit: UNIT_CODES.filter((unit) => totals.has(unit)).map((unit) => ({ unit, ...totals.get(unit)! })),
    lowStock: active.filter(isLowStock),
    outOfStock: active.filter((item) => item.quantity === 0),
  };
}
