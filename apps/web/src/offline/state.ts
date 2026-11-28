// Offline state of the app, as a pure reducer (no DOM, tested in Node).
//
// Four facts are kept apart on purpose:
//   - support:   can this browser and address use a service worker at all;
//   - readiness: is everything the app needs stored, and is this page
//                controlled by the worker that stores it (not "is a worker
//                installed");
//   - update:    is a newer version waiting, and is it being applied;
//   - connection: what the browser reports about the network. It is advisory
//                only and never decides readiness.

export type Support = 'supported' | 'insecure' | 'unsupported' | 'development';
export type Readiness = 'preparing' | 'ready' | 'failed';
export type UpdateState = 'none' | 'available' | 'applying';
export type Connection = 'online' | 'offline';
/** Why offline use is not ready: no worker could be registered, its install failed, or stored files are missing. */
export type OfflineFault = 'register' | 'install' | 'incomplete';
/** Outcome of the last update check. */
export type CheckResult = 'ok' | 'offline' | 'failed' | 'installFailed';

export interface OfflineState {
  readonly support: Support;
  readonly readiness: Readiness;
  readonly fault: OfflineFault | null;
  /** True when a service worker controls this page. */
  readonly controlled: boolean;
  /** Entries the worker expects in its precache, and how many are missing. Null until it has answered. */
  readonly expected: number | null;
  readonly missing: number | null;
  readonly update: UpdateState;
  readonly connection: Connection;
  /** Another tab applied an update; this page still runs the old code. */
  readonly staleTab: boolean;
  readonly checkedAt: string | null;
  readonly checkResult: CheckResult | null;
}

export type OfflineEvent =
  | { readonly type: 'registered' }
  | { readonly type: 'registerError' }
  | { readonly type: 'controlled'; readonly value: boolean }
  /** The worker answered: how many entries it expects and which are missing. */
  | { readonly type: 'precache'; readonly expected: number; readonly missing: number }
  /** A worker failed to install. `hadActive` tells a failed first install from a failed update. */
  | { readonly type: 'installFailed'; readonly hadActive: boolean }
  | { readonly type: 'repairStarted' }
  | { readonly type: 'needRefresh' }
  | { readonly type: 'applying' }
  | { readonly type: 'applyAborted' }
  | { readonly type: 'externalUpdate' }
  | { readonly type: 'connection'; readonly value: Connection }
  | { readonly type: 'checked'; readonly at: string; readonly result: CheckResult };

export function detectSupport(env: { readonly isSecureContext: boolean; readonly hasServiceWorker: boolean; readonly development?: boolean }): Support {
  // The dev server registers no worker on purpose (production builds only).
  if (env.development) return 'development';
  if (!env.hasServiceWorker) return env.isSecureContext ? 'unsupported' : 'insecure';
  return env.isSecureContext ? 'supported' : 'insecure';
}

export function initialState(support: Support, connection: Connection): OfflineState {
  return {
    support,
    readiness: support === 'supported' ? 'preparing' : 'failed',
    fault: null,
    controlled: false,
    expected: null,
    missing: null,
    update: 'none',
    connection,
    staleTab: false,
    checkedAt: null,
    checkResult: null,
  };
}

export function reduce(state: OfflineState, event: OfflineEvent): OfflineState {
  switch (event.type) {
    case 'registered':
      return state;
    case 'registerError':
      return state.readiness === 'ready' ? { ...state, checkResult: 'failed' } : { ...state, readiness: 'failed', fault: 'register' };
    case 'controlled': {
      const next = { ...state, controlled: event.value };
      // Losing control (for example after the worker was unregistered) ends readiness.
      return !event.value && state.readiness === 'ready' ? { ...next, readiness: 'preparing', expected: null, missing: null } : next;
    }
    case 'precache': {
      const base = { ...state, expected: event.expected, missing: event.missing };
      if (event.missing > 0) return { ...base, readiness: 'failed', fault: 'incomplete' };
      return state.controlled ? { ...base, readiness: 'ready', fault: null } : { ...base, readiness: 'preparing', fault: null };
    }
    case 'installFailed':
      // A failed update leaves the working version in place: readiness is untouched.
      return event.hadActive ? { ...state, checkResult: 'installFailed' } : { ...state, readiness: 'failed', fault: 'install' };
    case 'repairStarted':
      return { ...state, readiness: 'preparing', fault: null };
    case 'needRefresh':
      return state.update === 'applying' ? state : { ...state, update: 'available' };
    case 'applying':
      return { ...state, update: 'applying' };
    case 'applyAborted':
      return { ...state, update: state.update === 'applying' ? 'available' : state.update };
    case 'externalUpdate':
      return { ...state, staleTab: true, update: 'none' };
    case 'connection':
      return { ...state, connection: event.value };
    case 'checked':
      return { ...state, checkedAt: event.at, checkResult: event.result };
  }
}

export type ChipKind = 'ready' | 'preparing' | 'failed' | 'insecure' | 'unsupported' | 'development';
export type BannerKind = 'stale' | 'update' | 'failed' | 'offline' | 'offlineNotReady';

/** The status shown as a chip: always present. */
export function chipKind(state: OfflineState): ChipKind {
  if (state.support !== 'supported') return state.support;
  return state.readiness === 'ready' ? 'ready' : state.readiness === 'failed' ? 'failed' : 'preparing';
}

/**
 * The one state that needs attention right now, or null. Order: a stale page
 * first (its code may fail to load), then a waiting update, then a failed
 * preparation, then the connection.
 */
export function bannerKind(state: OfflineState): BannerKind | null {
  if (state.staleTab) return 'stale';
  if (state.update !== 'none') return 'update';
  if (state.support === 'supported' && state.readiness === 'failed') return 'failed';
  if (state.connection === 'offline') return state.readiness === 'ready' ? 'offline' : 'offlineNotReady';
  return null;
}

/** Text key of what a screen reader hears when the state changes. Null means nothing to announce. */
export function announcement(previous: OfflineState, next: OfflineState): string | null {
  if (previous.staleTab !== next.staleTab && next.staleTab) return 'stale';
  if (previous.update !== next.update && next.update === 'available') return 'update';
  if (previous.readiness !== next.readiness && next.support === 'supported') return next.readiness === 'ready' ? 'ready' : next.readiness === 'failed' ? 'failed' : null;
  if (previous.connection !== next.connection) return next.connection === 'offline' ? (next.readiness === 'ready' ? 'offline' : 'offlineNotReady') : 'online';
  return null;
}
