import { useEffect, useSyncExternalStore } from 'react';
import { updateGuards, type GuardReason } from './guard.ts';

/** Holds an update guard for `reason` while `active` is true. Released on change and on unmount. */
export function useUpdateGuard(active: boolean, reason: GuardReason) {
  useEffect(() => (active ? updateGuards.add(reason) : undefined), [active, reason]);
}

/** The reasons currently guarding this tab, live. */
export function useGuardReasons(): readonly GuardReason[] {
  return useSyncExternalStore(
    (listener) => updateGuards.subscribe(listener),
    () => updateGuards.reasons(),
  );
}
