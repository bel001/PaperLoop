// Coordination between open tabs of the app through a BroadcastChannel, so
// that one tab never applies an update while another tab has unfinished work.
//
// This is a best-effort protocol, and the app's safety does not depend on it:
// no tab ever reloads another tab, and a tab whose worker changed keeps
// running, with its in-memory work intact, until its own user reloads it.
// The channel only lets the tab that applies an update ask the others first.
//
// Without BroadcastChannel (very old browsers) the coordinator reports
// `supported: false` and the interface asks the user to confirm that no other
// tab has unfinished work.

import { GUARD_REASONS, type GuardReason } from './guard.ts';

export const CHANNEL_NAME = 'paperloop-offline-v1';

export interface ChannelLike {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  removeEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  close(): void;
}

type Message =
  | { readonly kind: 'presence'; readonly tab: string; readonly reasons: readonly GuardReason[] }
  | { readonly kind: 'query'; readonly tab: string }
  | { readonly kind: 'bye'; readonly tab: string };

const isReason = (value: unknown): value is GuardReason => (GUARD_REASONS as readonly unknown[]).includes(value);

/** Validates a message from the channel. Anything else is ignored. */
export function parseMessage(data: unknown): Message | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  const tab = m['tab'];
  if (typeof tab !== 'string' || tab.length === 0 || tab.length > 64) return null;
  if (m['kind'] === 'query' || m['kind'] === 'bye') return { kind: m['kind'], tab };
  if (m['kind'] === 'presence' && Array.isArray(m['reasons']) && m['reasons'].length <= GUARD_REASONS.length && m['reasons'].every(isReason)) {
    return { kind: 'presence', tab, reasons: m['reasons'] };
  }
  return null;
}

export interface TabsSummary {
  readonly supported: boolean;
  /** Other tabs that answered. */
  readonly tabs: number;
  /** Other tabs that reported unfinished work. */
  readonly busyTabs: number;
  readonly reasons: readonly GuardReason[];
}

export interface CoordinatorOptions {
  readonly id: string;
  /** Null when BroadcastChannel does not exist. */
  readonly channel: ChannelLike | null;
  readonly now: () => number;
  readonly getReasons: () => readonly GuardReason[];
  /** Presence older than this is ignored in `summary()`. */
  readonly ttlMs?: number;
}

export class TabCoordinator {
  private readonly id: string;
  private readonly channel: ChannelLike | null;
  private readonly now: () => number;
  private readonly getReasons: () => readonly GuardReason[];
  private readonly ttlMs: number;
  private readonly seen = new Map<string, { reasons: readonly GuardReason[]; at: number }>();
  private readonly onMessage = (event: { data: unknown }) => {
    const message = parseMessage(event.data);
    if (!message || message.tab === this.id) return;
    if (message.kind === 'presence') this.seen.set(message.tab, { reasons: message.reasons, at: this.now() });
    else if (message.kind === 'bye') this.seen.delete(message.tab);
    else this.announce();
  };

  constructor(options: CoordinatorOptions) {
    this.id = options.id;
    this.channel = options.channel;
    this.now = options.now;
    this.getReasons = options.getReasons;
    this.ttlMs = options.ttlMs ?? 15_000;
  }

  get supported(): boolean {
    return this.channel !== null;
  }

  start() {
    this.channel?.addEventListener('message', this.onMessage);
    this.channel?.postMessage({ kind: 'query', tab: this.id });
    this.announce();
  }

  stop() {
    this.channel?.postMessage({ kind: 'bye', tab: this.id });
    this.channel?.removeEventListener('message', this.onMessage);
    this.channel?.close();
    this.seen.clear();
  }

  /** Tells the other tabs which reasons this tab has now. Call it when the guards change and now and then. */
  announce() {
    this.channel?.postMessage({ kind: 'presence', tab: this.id, reasons: [...this.getReasons()] });
  }

  /** What is known from presence messages that are still fresh. Cheap, for display. */
  summary(): TabsSummary {
    const cutoff = this.now() - this.ttlMs;
    for (const [tab, entry] of this.seen) if (entry.at < cutoff) this.seen.delete(tab);
    return this.summarize([...this.seen.values()]);
  }

  /**
   * Asks every tab to answer now and returns only what came back within
   * `waitMs`. Used right before applying an update, so a stale or missing
   * heartbeat can neither block nor allow it.
   */
  async check(waitMs: number, sleep: (ms: number) => Promise<void>): Promise<TabsSummary> {
    if (!this.channel) return { supported: false, tabs: 0, busyTabs: 0, reasons: [] };
    const asked = this.now();
    this.channel.postMessage({ kind: 'query', tab: this.id });
    await sleep(waitMs);
    return this.summarize([...this.seen.values()].filter((entry) => entry.at >= asked));
  }

  private summarize(entries: readonly { reasons: readonly GuardReason[] }[]): TabsSummary {
    const busy = entries.filter((entry) => entry.reasons.length > 0);
    const reasons = GUARD_REASONS.filter((reason) => busy.some((entry) => entry.reasons.includes(reason)));
    return { supported: this.supported, tabs: entries.length, busyTabs: busy.length, reasons };
  }
}
