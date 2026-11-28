// Persistent storage policy. The browser decides whether to keep the site's
// data when space runs low; "persistent" asks it not to evict without the
// user. PaperLoop asks once, after the user creates or imports a workspace
// (a user action), never promises the answer, and keeps export as the backup.

export type PersistOutcome = 'granted' | 'already' | 'denied' | 'unsupported' | 'error';

export interface PersistRecord {
  readonly outcome: PersistOutcome;
  readonly at: string;
}

export interface StorageLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

/** True when the app should make its one automatic request now. */
export function shouldAsk(input: { readonly record: PersistRecord | null; readonly before: number | undefined; readonly now: number }): boolean {
  // `before` is undefined until the first count is known: the first observation never asks,
  // so opening the app with existing workspaces does not trigger a permission prompt.
  return input.record === null && input.before !== undefined && input.now > input.before;
}

/** Asks the browser, checking the existing state first. Never throws. */
export async function requestPersistence(storage: StorageLike | undefined, now: () => string): Promise<PersistRecord> {
  const at = now();
  if (!storage?.persist) return { outcome: 'unsupported', at };
  try {
    if (storage.persisted && (await storage.persisted())) return { outcome: 'already', at };
    return { outcome: (await storage.persist()) ? 'granted' : 'denied', at };
  } catch {
    return { outcome: 'error', at };
  }
}

export function parseRecord(text: string | null): PersistRecord | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as Partial<PersistRecord> | null;
    const outcomes: readonly string[] = ['granted', 'already', 'denied', 'unsupported', 'error'];
    if (value && typeof value.outcome === 'string' && outcomes.includes(value.outcome) && typeof value.at === 'string') {
      return { outcome: value.outcome as PersistOutcome, at: value.at };
    }
  } catch {
    /* Unreadable: treated as never asked. */
  }
  return null;
}
