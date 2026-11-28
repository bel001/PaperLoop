// Pure search and filter logic for the inventory screen.

import { isLowStock, isUnitCode, type Item, type UnitCode } from '@paperloop/core';

export type StatusFilter = 'active' | 'archived' | 'all';

export interface InventoryFilter {
  readonly query: string;
  readonly status: StatusFilter;
  readonly unit: UnitCode | 'all';
  readonly lowOnly: boolean;
}

export const DEFAULT_FILTER: InventoryFilter = { query: '', status: 'active', unit: 'all', lowOnly: false };

/** Case- and accent-insensitive form used for matching ("Café" matches "cafe"). */
export const fold = (value: string): string => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('en').trim();

export function filterItems(items: readonly Item[], filter: InventoryFilter): Item[] {
  const terms = fold(filter.query).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    if (filter.status === 'active' && item.archived) return false;
    if (filter.status === 'archived' && !item.archived) return false;
    if (filter.unit !== 'all' && item.unit !== filter.unit) return false;
    if (filter.lowOnly && !isLowStock(item)) return false;
    if (terms.length === 0) return true;
    const haystack = `${fold(item.name)} ${fold(item.sku)}`;
    return terms.every((term) => haystack.includes(term));
  });
}

/** Reads a filter from URL search params, ignoring unknown values. */
export function filterFromParams(params: URLSearchParams): InventoryFilter {
  const status = params.get('status');
  const unit = params.get('unit');
  return {
    query: params.get('q') ?? '',
    status: status === 'archived' || status === 'all' ? status : 'active',
    unit: isUnitCode(unit) ? unit : 'all',
    lowOnly: params.get('low') === '1',
  };
}

export function filterToParams(filter: InventoryFilter): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.query) params.set('q', filter.query);
  if (filter.status !== 'active') params.set('status', filter.status);
  if (filter.unit !== 'all') params.set('unit', filter.unit);
  if (filter.lowOnly) params.set('low', '1');
  return params;
}
