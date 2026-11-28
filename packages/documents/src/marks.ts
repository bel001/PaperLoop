// Turns measured dark fractions (one per bubble) into numbers. The rules are
// deliberately strict: anything ambiguous is reported as unclear and must be
// decided by a person. A wrong number is worse than no number.

import type { CheckoutLine, ItemId } from '@paperloop/core';
import { bubbleId, FIELDS, PLACES, type MarkField, type Place } from './template.ts';

/** A bubble at or above this dark fraction is filled. */
export const FILLED = 0.45;
/** Between FAINT and FILLED a bubble is a stray or weak mark. */
export const FAINT = 0.2;
/** Largest value one field can hold (three digit rows). */
export const MAX_FIELD_VALUE = 999;

export type RowStatus = 'digit' | 'empty' | 'unclear';
export type FieldStatus = 'read' | 'empty' | 'unclear';

export interface RowReading {
  readonly place: Place;
  readonly status: RowStatus;
  readonly digit: number | null;
  /** Dark fraction of each bubble, digits 0–9. */
  readonly fractions: readonly number[];
}

export interface FieldReading {
  readonly line: number;
  readonly itemId: ItemId;
  readonly field: MarkField;
  readonly status: FieldStatus;
  /** The number read, 0 when empty, null when unclear. */
  readonly value: number | null;
  /** 0–1. How far the decisive fractions are from the thresholds. */
  readonly confidence: number;
  readonly rows: readonly RowReading[];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function readRow(place: Place, fractions: readonly number[]): RowReading & { confidence: number } {
  const filled = fractions.flatMap((f, d) => (f >= FILLED ? [d] : []));
  const faint = fractions.filter((f) => f >= FAINT && f < FILLED).length;
  const sorted = [...fractions].sort((a, b) => b - a);
  const top = sorted[0] ?? 0;
  const next = sorted[1] ?? 0;
  if (filled.length === 1 && faint === 0) {
    return { place, status: 'digit', digit: filled[0]!, fractions, confidence: clamp01((top - next) / 0.6) };
  }
  if (filled.length === 0 && faint === 0) {
    return { place, status: 'empty', digit: null, fractions, confidence: clamp01((FILLED - top) / FILLED) };
  }
  return { place, status: 'unclear', digit: null, fractions, confidence: 0 };
}

export function readField(line: number, itemId: ItemId, field: MarkField, fractionOf: (id: string) => number): FieldReading {
  const rows = PLACES.map((place) => {
    const fractions = Array.from({ length: 10 }, (_, digit) => {
      const f = fractionOf(bubbleId(line, field, place, digit));
      return Number.isFinite(f) ? clamp01(f) : 0;
    });
    return readRow(place, fractions);
  });
  const confidence = Math.min(...rows.map((r) => r.confidence));
  const strip = (r: (typeof rows)[number]): RowReading => ({ place: r.place, status: r.status, digit: r.digit, fractions: r.fractions });
  const base = { line, itemId, field, rows: rows.map(strip) };
  if (rows.some((r) => r.status === 'unclear')) return { ...base, status: 'unclear', value: null, confidence: 0 };
  if (rows.every((r) => r.status === 'empty')) return { ...base, status: 'empty', value: 0, confidence };
  const value = rows.reduce((sum, r) => sum + (r.digit ?? 0) * r.place, 0);
  return { ...base, status: 'read', value, confidence };
}

/** Reads both fields of every line. `fractions` maps bubble IDs to dark fractions. */
export function readMarks(lines: readonly CheckoutLine[], fractions: ReadonlyMap<string, number>): FieldReading[] {
  const fractionOf = (id: string) => fractions.get(id) ?? Number.NaN;
  return lines.flatMap((line, index) => FIELDS.map((field) => readField(index, line.itemId, field, fractionOf)));
}

export interface FieldValue {
  readonly itemId: ItemId;
  readonly field: MarkField;
  readonly value: number;
}

/** Submission changes for the confirmed values. A value of 0 is no change. */
export function changesFromValues(values: readonly FieldValue[]): { kind: MarkField; itemId: ItemId; amount: number }[] {
  return values.filter((v) => v.value > 0).map((v) => ({ kind: v.field, itemId: v.itemId, amount: v.value }));
}
