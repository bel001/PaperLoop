// Locale-aware helpers that turn language-independent codes into text.

import type { Item, Operation, UnitCode } from '@paperloop/core';
import type { AppError } from '../storage/errors.ts';
import { format, type Dictionary, type Locale } from './dictionary.ts';

export function createFormatters(locale: Locale, t: Dictionary) {
  const number = new Intl.NumberFormat(locale);
  const plural = new Intl.PluralRules(locale);
  const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  const quantity = (value: number, unit: UnitCode) => {
    const u = t.units[unit];
    return `${number.format(value)} ${plural.select(value) === 'one' ? u.one : u.other}`;
  };

  /** Picks the plural form for n and fills {n}. */
  const count = (forms: { readonly one: string; readonly other: string }, n: number) =>
    format(plural.select(n) === 'one' ? forms.one : forms.other, { n: number.format(n) });

  const date = (iso: string) => dateTime.format(new Date(iso));

  const ago = (iso: string, nowMs = Date.now()) => {
    const seconds = Math.round((new Date(iso).getTime() - nowMs) / 1000);
    const abs = Math.abs(seconds);
    if (abs < 60) return relative.format(seconds, 'second');
    if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
    if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');
    if (abs < 86400 * 30) return relative.format(Math.round(seconds / 86400), 'day');
    return date(iso);
  };

  const bytes = (value: number) => {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let v = value;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${new Intl.NumberFormat(locale, { maximumFractionDigits: i === 0 ? 0 : 1 }).format(v)} ${units[i]}`;
  };

  /** Translates an AppError code such as "stock.insufficient". */
  const error = (e: AppError): string => {
    const [group, key] = e.code.split('.') as [string, string];
    const table = (t.errors as unknown as Record<string, Record<string, string>>)[group];
    const template = table?.[key] ?? t.errors.storage.failed;
    const details = Object.fromEntries(
      Object.entries(e.details ?? {}).map(([k, v]) => [k, typeof v === 'number' ? number.format(v) : v]),
    );
    return format(template, details);
  };

  /** Human-readable summary of an operation, using item names from a snapshot. */
  const operation = (op: Operation, itemsBefore: Readonly<Record<string, Item>>, itemsAfter: Readonly<Record<string, Item>>): string => {
    const ops = t.history.ops;
    const nameOf = (id: string) => itemsAfter[id]?.name ?? itemsBefore[id]?.name ?? id;
    switch (op.type) {
      case 'workspace.initialized':
        return ops.initialized;
      case 'item.created':
        return format(ops.created, { item: nameOf(op.item.id), qty: quantity(op.initialQuantity, op.item.unit) });
      case 'item.updated':
        return format(ops.updated, { item: nameOf(op.itemId) });
      case 'stock.adjusted': {
        const unit = itemsAfter[op.itemId]?.unit ?? 'unit';
        const text = format(op.direction === 'add' ? ops.added : ops.removed, { item: nameOf(op.itemId), qty: quantity(op.amount, unit) });
        return `${text} · ${format(ops.reason, { reason: t.reasons[op.reason] })}`;
      }
      case 'item.archived':
        return format(ops.archived, { item: nameOf(op.itemId) });
      case 'item.restored':
        return format(ops.restored, { item: nameOf(op.itemId) });
      case 'merge.applied':
        return count(ops.merged, op.sources.length);
    }
  };

  return { number, quantity, count, date, ago, bytes, error, operation };
}

export type Formatters = ReturnType<typeof createFormatters>;
