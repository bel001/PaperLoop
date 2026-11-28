// The page side of the messages the service worker answers (see src/sw.ts).

export interface PrecacheStatus {
  readonly expected: number;
  readonly missing: readonly string[];
}

export interface WorkerLike {
  postMessage(message: unknown, transfer: Transferable[]): void;
}

/**
 * Asks a worker for its precache status (or asks it to repair what is
 * missing, which needs the network). Resolves null when the worker does not
 * answer in time or answers with something unexpected: the caller treats
 * that as "not verified", never as "ready".
 */
export function askWorker(worker: WorkerLike, type: 'GET_PRECACHE_STATUS' | 'REPAIR_PRECACHE', timeoutMs: number): Promise<PrecacheStatus | null> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    // Closing both ends also frees the one that was never transferred (no answer, or an error).
    const close = () => {
      channel.port1.close();
      channel.port2.close();
    };
    const timer = setTimeout(() => {
      close();
      resolve(null);
    }, timeoutMs);
    channel.port1.onmessage = (event: MessageEvent) => {
      clearTimeout(timer);
      close();
      const data = event.data as { type?: unknown; expected?: unknown; missing?: unknown } | null;
      const ok = data?.type === 'PRECACHE_STATUS' && Number.isSafeInteger(data.expected) && Array.isArray(data.missing) && data.missing.every((m) => typeof m === 'string');
      resolve(ok ? { expected: data.expected as number, missing: data.missing as string[] } : null);
    };
    try {
      worker.postMessage({ type }, [channel.port2]);
    } catch {
      clearTimeout(timer);
      close();
      resolve(null);
    }
  });
}
