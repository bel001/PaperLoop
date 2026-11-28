import { registerSW } from 'virtual:pwa-register';
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider.tsx';
import { useWorkspaces } from '../storage/queries.ts';
import { useToast } from '../ui/Toasts.tsx';
import { decideApply, updateGuards, type ApplyDecision } from './guard.ts';
import { parseRecord, requestPersistence, shouldAsk, type PersistRecord } from './persist.ts';
import { announcement, detectSupport, initialState, reduce, type OfflineState } from './state.ts';
import { askWorker } from './sw-client.ts';
import { CHANNEL_NAME, TabCoordinator, type TabsSummary } from './tabs.ts';
import { useGuardReasons } from './useUpdateGuard.ts';

const PERSIST_KEY = 'paperloop.persist';
const HOUR_MS = 60 * 60 * 1000;
const NO_TABS: TabsSummary = { supported: true, tabs: 0, busyTabs: 0, reasons: [] };

export type ApplyResult = 'applying' | 'blocked' | 'needsConfirmation';

export interface OfflineApi {
  readonly state: OfflineState;
  /** Identifies this build (PAPERLOOP_BUILD_ID, or "dev"). */
  readonly buildId: string;
  /** What the other tabs reported at the last look. */
  readonly tabs: TabsSummary;
  /** Why the last attempt to apply an update was refused, if it was. */
  readonly blocked: ApplyDecision | null;
  readonly laterDismissed: boolean;
  readonly persist: PersistRecord | null;
  dismissLater(): void;
  checkForUpdates(): Promise<void>;
  applyUpdate(options?: { readonly confirmedNoOtherTabs?: boolean }): Promise<ApplyResult>;
  /** Reloads this page unless it has unfinished work. Returns false when refused. */
  reloadNow(): boolean;
  repair(): Promise<void>;
  askPersistence(): Promise<void>;
}

const OfflineContext = createContext<OfflineApi | null>(null);

export function useOffline(): OfflineApi {
  const value = useContext(OfflineContext);
  if (!value) throw new Error('useOffline must be used inside <OfflineProvider>.');
  return value;
}

const readRecord = (): PersistRecord | null => {
  try {
    return parseRecord(localStorage.getItem(PERSIST_KEY));
  } catch {
    return null;
  }
};
const writeRecord = (record: PersistRecord) => {
  try {
    localStorage.setItem(PERSIST_KEY, JSON.stringify(record));
  } catch {
    /* Storage unavailable: the request is simply asked again next time. */
  }
};
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
let registered = false;

/**
 * Registers the service worker (production builds only), keeps the offline
 * state, and owns the update flow. Nothing here reloads a page by itself: the
 * only reload is the one in applyUpdate/reloadNow, started by the user in this
 * tab. Other tabs that notice a new worker only show a notice.
 */
export function OfflineProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const toast = useToast();
  const [state, dispatch] = useReducer(reduce, undefined, () =>
    initialState(
      detectSupport({ isSecureContext: window.isSecureContext, hasServiceWorker: 'serviceWorker' in navigator, development: import.meta.env.DEV }),
      navigator.onLine ? 'online' : 'offline',
    ),
  );
  const guardReasons = useGuardReasons();
  const [tabs, setTabs] = useState<TabsSummary>(NO_TABS);
  const [blocked, setBlocked] = useState<ApplyDecision | null>(null);
  const [laterDismissed, setLaterDismissed] = useState(false);
  const [persist, setPersist] = useState<PersistRecord | null>(readRecord);
  const [announce, setAnnounce] = useState('');
  const workspaces = useWorkspaces();

  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined);
  const updateWorker = useRef<(() => Promise<void>) | undefined>(undefined);
  const hadController = useRef(false);
  const initiated = useRef(false);
  const previous = useRef(state);
  const coordinator = useRef<TabCoordinator | null>(null);

  // ---- verification: is the page controlled, and is everything stored? ----
  const verify = useCallback(async (): Promise<boolean> => {
    if (!('serviceWorker' in navigator)) return false;
    const reg = registration.current ?? (await navigator.serviceWorker.getRegistration());
    const controller = navigator.serviceWorker.controller;
    dispatch({ type: 'controlled', value: controller !== null });
    const worker = controller ?? reg?.active ?? null;
    if (!worker) return false;
    const status = await askWorker(worker, 'GET_PRECACHE_STATUS', 4000);
    if (status) dispatch({ type: 'precache', expected: status.expected, missing: status.missing.length });
    return status !== null;
  }, []);

  const noticeExternalUpdate = useCallback(() => {
    if (initiated.current) return;
    dispatch({ type: 'externalUpdate' });
  }, []);

  // ---- registration ----
  useEffect(() => {
    if (state.support !== 'supported' || registered) return;
    registered = true;
    hadController.current = navigator.serviceWorker.controller !== null;

    const watch = (worker: ServiceWorker | null, hadActive: boolean) => {
      if (!worker) return;
      let installed = false;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed') installed = true;
        // A worker that goes redundant without ever installing failed to install.
        if (worker.state === 'redundant' && !installed) dispatch({ type: 'installFailed', hadActive });
        if (worker.state === 'activated') void verify();
      });
    };

    updateWorker.current = registerSW({
      immediate: true,
      onRegisteredSW(_url, reg) {
        if (!reg) return;
        registration.current = reg;
        dispatch({ type: 'registered' });
        watch(reg.installing, reg.active !== null);
        reg.addEventListener('updatefound', () => watch(reg.installing, reg.active !== null));
        void verify();
      },
      onOfflineReady: () => void verify(),
      onNeedRefresh: () => dispatch({ type: 'needRefresh' }),
      onRegisterError: () => dispatch({ type: 'registerError' }),
      // vite-plugin-pwa would reload every tab that saw the waiting worker. We decide instead:
      // the tab that asked reloads, every other tab only shows a notice.
      onNeedReload: () => {
        if (initiated.current) window.location.reload();
        else noticeExternalUpdate();
      },
    });

    const onControllerChange = () => {
      if (initiated.current) return;
      if (hadController.current) noticeExternalUpdate();
      else {
        // First install claimed this page: nothing was replaced.
        hadController.current = true;
        void verify();
      }
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  }, [state.support, verify, noticeExternalUpdate]);

  // While preparing, ask again now and then (the worker may still be installing).
  useEffect(() => {
    if (state.support !== 'supported' || state.readiness !== 'preparing') return;
    let attempts = 0;
    const id = window.setInterval(() => {
      if (++attempts > 30) window.clearInterval(id);
      else void verify();
    }, 1500);
    return () => window.clearInterval(id);
  }, [state.support, state.readiness, verify]);

  // ---- connection ----
  useEffect(() => {
    const online = () => dispatch({ type: 'connection', value: 'online' });
    const offline = () => dispatch({ type: 'connection', value: 'offline' });
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
    };
  }, []);

  // ---- other tabs ----
  useEffect(() => {
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL_NAME) : null;
    const id = crypto.randomUUID().slice(0, 12);
    const tabsCoordinator = new TabCoordinator({ id, channel, now: () => Date.now(), getReasons: () => updateGuards.reasons() });
    coordinator.current = tabsCoordinator;
    tabsCoordinator.start();
    const stop = () => tabsCoordinator.stop();
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      stop();
      coordinator.current = null;
    };
  }, []);
  useEffect(() => coordinator.current?.announce(), [guardReasons]);
  // While an update waits, look at the other tabs now and then, only to show why it may be blocked.
  useEffect(() => {
    if (state.update !== 'available') return;
    let live = true;
    const look = async () => {
      const summary = await coordinator.current?.check(200, sleep);
      if (live && summary) setTabs(summary);
    };
    void look();
    const id = window.setInterval(() => void look(), 3000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [state.update]);

  // ---- update checks ----
  const checkForUpdates = useCallback(async () => {
    const at = new Date().toISOString();
    const reg = registration.current;
    if (!reg) return;
    try {
      await reg.update();
      dispatch({ type: 'checked', at, result: 'ok' });
      if (reg.waiting) dispatch({ type: 'needRefresh' });
    } catch {
      dispatch({ type: 'checked', at, result: navigator.onLine ? 'failed' : 'offline' });
    }
  }, []);

  const lastChecked = useRef<string | null>(null);
  lastChecked.current = state.checkedAt;
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || state.support !== 'supported') return;
      const last = lastChecked.current ? Date.parse(lastChecked.current) : 0;
      if (Date.now() - last > HOUR_MS) void checkForUpdates();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [checkForUpdates, state.support]);

  const applyUpdate = useCallback<OfflineApi['applyUpdate']>(
    async ({ confirmedNoOtherTabs = false } = {}) => {
      const summary = (await coordinator.current?.check(250, sleep)) ?? { ...NO_TABS, supported: false };
      setTabs(summary);
      if (!summary.supported && !confirmedNoOtherTabs) return 'needsConfirmation';
      // The tab's own guards are read after the wait, so work started meanwhile still counts.
      const decision = decideApply(updateGuards.reasons(), summary.busyTabs);
      if (!decision.allowed) {
        setBlocked(decision);
        return 'blocked';
      }
      setBlocked(null);
      initiated.current = true;
      dispatch({ type: 'applying' });
      try {
        await updateWorker.current?.();
      } catch {
        /* Handled by the timeout below. */
      }
      // The reload follows the worker taking control. If it never comes, say so and undo.
      window.setTimeout(() => {
        if (!initiated.current) return;
        initiated.current = false;
        dispatch({ type: 'applyAborted' });
        toast(t.offline.banner.updateFailed, 'error');
      }, 10_000);
      return 'applying';
    },
    [t, toast],
  );

  const reloadNow = useCallback(() => {
    if (updateGuards.reasons().length > 0) {
      setBlocked(decideApply(updateGuards.reasons(), 0));
      return false;
    }
    window.location.reload();
    return true;
  }, []);

  const repair = useCallback(async () => {
    const worker = navigator.serviceWorker?.controller ?? registration.current?.active;
    if (!worker) return;
    dispatch({ type: 'repairStarted' });
    const status = await askWorker(worker, 'REPAIR_PRECACHE', 30_000);
    if (status) dispatch({ type: 'precache', expected: status.expected, missing: status.missing.length });
    else await verify();
  }, [verify]);

  // ---- persistent storage ----
  const askPersistence = useCallback(async () => {
    const record = await requestPersistence(navigator.storage, () => new Date().toISOString());
    writeRecord(record);
    setPersist(record);
    if (record.outcome === 'granted') toast(t.offline.toast.persistGranted);
    else if (record.outcome === 'denied') toast(t.offline.toast.persistDenied);
  }, [t, toast]);

  const persistRecord = useRef(persist);
  persistRecord.current = persist;
  const before = useRef<number | undefined>(undefined);
  const count = workspaces?.length;
  useEffect(() => {
    if (count === undefined) return;
    const prior = before.current;
    before.current = count;
    if (shouldAsk({ record: persistRecord.current, before: prior, now: count })) void askPersistence();
  }, [count, askPersistence]);

  // ---- announcements for screen readers: changes only ----
  useEffect(() => {
    const key = announcement(previous.current, state);
    previous.current = state;
    if (key) setAnnounce(t.offline.announce[key as keyof typeof t.offline.announce]);
  }, [state, t]);

  const value = useMemo<OfflineApi>(
    () => ({
      state,
      buildId: __BUILD_ID__,
      tabs,
      blocked,
      laterDismissed,
      persist,
      dismissLater: () => setLaterDismissed(true),
      checkForUpdates,
      applyUpdate,
      reloadNow,
      repair,
      askPersistence,
    }),
    [state, tabs, blocked, laterDismissed, persist, checkForUpdates, applyUpdate, reloadNow, repair, askPersistence],
  );

  return (
    <OfflineContext.Provider value={value}>
      {children}
      <div className="sr-only" role="status" aria-live="polite" data-testid="offline-announcer">
        {announce}
      </div>
    </OfflineContext.Provider>
  );
}
