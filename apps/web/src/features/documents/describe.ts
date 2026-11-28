// Human-readable text for document changes and their merge outcomes.
import type { ChangeOutcome, DocumentChange, UnitCode } from '@paperloop/core';
import { format, type Dictionary } from '../../i18n/dictionary.ts';
import type { Formatters } from '../../i18n/messages.ts';

export function describeChange(change: DocumentChange, unit: UnitCode, t: Dictionary, f: Formatters): string {
  switch (change.kind) {
    case 'withdraw':
      return `${t.review.kinds.withdraw}: ${f.quantity(change.amount, unit)}`;
    case 'add':
      return `${t.review.kinds.add}: ${f.quantity(change.amount, unit)}`;
    case 'set':
      return change.field === 'name' ? `${t.review.kinds.name}: “${change.value}”` : `${t.review.kinds.minimum}: ${f.number.format(change.value)}`;
  }
}

export function describeOutcome(change: DocumentChange, outcome: ChangeOutcome, unit: UnitCode, t: Dictionary, f: Formatters): string {
  const p = t.provenance;
  switch (outcome.status) {
    case 'applied':
      if ('value' in outcome) return p.appliedValue;
      if (change.kind === 'withdraw' && outcome.amount < change.amount) {
        const partial = format(p.partial, { qty: f.quantity(outcome.amount, unit), requested: f.number.format(change.amount) });
        return outcome.reason ? `${partial} · ${outcome.reason}` : partial;
      }
      return format(p.applied, { qty: f.quantity(outcome.amount, unit) });
    case 'unchanged':
      return p.unchanged;
    case 'superseded':
      return p.superseded;
    case 'rejected':
      return format(p.rejected, { reason: outcome.reason });
  }
}
