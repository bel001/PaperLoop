import { isLowStock, type Item } from '@paperloop/core';
import type { Dictionary } from '../../i18n/dictionary.ts';
import type { BadgeTone } from '../../ui/Page.tsx';

/** One status per item, in priority order: archived, out of stock, low, in stock. */
export function stockStatus(item: Item, t: Dictionary): { tone: BadgeTone; label: string } {
  if (item.archived) return { tone: 'archived', label: t.inventory.badgeArchived };
  if (item.quantity === 0) return { tone: 'out', label: t.inventory.badgeOut };
  if (isLowStock(item)) return { tone: 'low', label: t.inventory.badgeLow };
  return { tone: 'ok', label: t.inventory.badgeOk };
}
