// Update guards: reasons why applying an update now could lose work in
// progress. A guard is added while something unsaved exists in this tab and
// released when it is gone. The registry is plain TypeScript (no DOM), so it
// is tested in Node and used from React through useSyncExternalStore.

export const GUARD_REASONS = ['dialog', 'scan-review', 'transcription'] as const;
export type GuardReason = (typeof GUARD_REASONS)[number];

export class UpdateGuards {
  private counts = new Map<GuardReason, number>();
  private listeners = new Set<() => void>();
  private snapshot: readonly GuardReason[] = [];

  /** Registers a reason and returns the function that releases it. Releasing twice does nothing. */
  add(reason: GuardReason): () => void {
    this.counts.set(reason, (this.counts.get(reason) ?? 0) + 1);
    this.changed();
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const left = (this.counts.get(reason) ?? 1) - 1;
      if (left <= 0) this.counts.delete(reason);
      else this.counts.set(reason, left);
      this.changed();
    };
  }

  /** Active reasons without repeats, in a fixed order. The same array is returned until something changes. */
  reasons(): readonly GuardReason[] {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed() {
    const next = GUARD_REASONS.filter((reason) => this.counts.has(reason));
    const same = next.length === this.snapshot.length && next.every((reason, i) => reason === this.snapshot[i]);
    if (same) return;
    this.snapshot = next;
    for (const listener of [...this.listeners]) listener();
  }
}

/** The guards of this tab. */
export const updateGuards = new UpdateGuards();

export interface ApplyDecision {
  readonly allowed: boolean;
  /** This tab's own reasons. */
  readonly local: readonly GuardReason[];
  /** Number of other tabs that reported unfinished work. */
  readonly busyTabs: number;
}

/** Applying is allowed only when neither this tab nor any other tab has unfinished work. */
export function decideApply(local: readonly GuardReason[], busyTabs: number): ApplyDecision {
  return { allowed: local.length === 0 && busyTabs === 0, local, busyTabs };
}
