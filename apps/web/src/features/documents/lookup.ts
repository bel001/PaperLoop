import type { DocumentCheckout } from '@paperloop/core';

/** "doc_6f1c2a9b-..." becomes "doc_6f1c2a9b": enough to tell documents apart on screen and on paper. */
export const shortId = (id: string): string => {
  const [prefix, rest = ''] = id.split('_');
  return `${prefix}_${rest.slice(0, 8)}`;
};

/** Finds a checkout by its full ID or by a unique prefix of at least 12 characters (as printed). */
export function findDocument(checkouts: readonly DocumentCheckout[], typed: string): DocumentCheckout | null {
  const value = typed.trim();
  if (!value) return null;
  const exact = checkouts.find((c) => c.documentId === value);
  if (exact) return exact;
  if (value.length < 12) return null;
  const matches = checkouts.filter((c) => c.documentId.startsWith(value));
  return matches.length === 1 ? matches[0]! : null;
}
