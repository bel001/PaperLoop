import { CircleCheck, Download, Info, LoaderCircle, Lock, RefreshCw, ShieldAlert, TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { format } from '../i18n/dictionary.ts';
import { useI18n } from '../i18n/I18nProvider.tsx';
import { Notice } from '../ui/Page.tsx';
import { useOffline } from './OfflineProvider.tsx';
import { bannerKind, chipKind, type BannerKind, type ChipKind } from './state.ts';
import { useGuardReasons } from './useUpdateGuard.ts';

const CHIP_ICONS: Record<ChipKind, LucideIcon> = {
  ready: CircleCheck,
  preparing: LoaderCircle,
  failed: TriangleAlert,
  insecure: Lock,
  unsupported: ShieldAlert,
  development: Info,
};

/** The offline status: icon and text, never color alone. Visible in the sidebar and on the More page. */
export function OfflineChip() {
  const { t } = useI18n();
  const { state } = useOffline();
  const kind = chipKind(state);
  const Icon = CHIP_ICONS[kind];
  return (
    <p className={`offline-chip offline-chip--${kind}`} data-testid="offline-chip" data-state={kind} data-connection={state.connection}>
      <Icon aria-hidden="true" />
      <span>
        {t.offline.chip[kind]}
        {state.connection === 'offline' && ` · ${t.offline.settings.offline}`}
      </span>
    </p>
  );
}

const BANNER_ICONS: Record<BannerKind, LucideIcon> = { stale: RefreshCw, update: Download, failed: TriangleAlert, offline: WifiOff, offlineNotReady: WifiOff };
const BANNER_TONES: Record<BannerKind, 'info' | 'warning'> = { stale: 'warning', update: 'info', failed: 'warning', offline: 'info', offlineNotReady: 'warning' };

/**
 * One line for the state that needs attention now. The update is never
 * applied by itself: "Update now" is a user action, disabled (with the
 * reason shown) while this tab or another has unfinished work.
 */
export function OfflineBanner() {
  const { t } = useI18n();
  const offline = useOffline();
  const local = useGuardReasons();
  const [confirming, setConfirming] = useState(false);
  const kind = bannerKind(offline.state);
  if (!kind || (kind === 'update' && offline.laterDismissed && offline.state.update === 'available')) return null;

  const Icon = BANNER_ICONS[kind];
  const text = t.offline.banner[kind];
  const reasons = local.map((reason) => t.offline.reasons[reason]).join('; ');
  const otherBusy = offline.tabs.busyTabs > 0;
  const applying = offline.state.update === 'applying';
  const noChannel = kind === 'update' && !offline.tabs.supported;
  const blockedLocal = local.length > 0;
  const blocked = blockedLocal || (kind === 'update' && otherBusy);

  const why = [
    blockedLocal ? format(t.offline.banner.blockedThisTab, { reasons }) : '',
    kind === 'update' && otherBusy ? t.offline.banner.blockedOtherTabs : '',
    kind === 'update' && noChannel ? t.offline.banner.noChannel : '',
  ].filter(Boolean);

  return (
    <div className={`offline-banner offline-banner--${BANNER_TONES[kind]}`} data-testid="offline-banner" data-kind={kind}>
      <Icon aria-hidden="true" />
      <div className="offline-banner__body">
        <p>{applying ? t.offline.banner.updating : text}</p>
        {why.length > 0 && (
          <ul id="offline-banner-why" className="offline-banner__why" data-testid="offline-banner-why">
            {why.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="offline-banner__actions">
        {kind === 'update' && (
          <>
            <button
              type="button"
              className="button button--primary button--small"
              disabled={blocked || applying || confirming}
              aria-describedby={why.length > 0 ? 'offline-banner-why' : undefined}
              data-testid="update-now"
              onClick={async () => {
                setConfirming(true);
                await offline.applyUpdate(noChannel ? { confirmedNoOtherTabs: true } : {});
                setConfirming(false);
              }}
            >
              {noChannel ? t.offline.actions.updateAnyway : t.offline.actions.updateNow}
            </button>
            <button type="button" className="button button--ghost button--small" onClick={offline.dismissLater} disabled={applying} data-testid="update-later">
              {t.offline.actions.later}
            </button>
          </>
        )}
        {kind === 'stale' && (
          <button
            type="button"
            className="button button--primary button--small"
            disabled={blockedLocal}
            aria-describedby={why.length > 0 ? 'offline-banner-why' : undefined}
            data-testid="reload-now"
            onClick={() => offline.reloadNow()}
          >
            {t.offline.actions.reload}
          </button>
        )}
        {kind === 'failed' && (
          <button type="button" className="button button--secondary button--small" data-testid="retry-offline" onClick={() => (offline.state.fault === 'incomplete' ? void offline.repair() : offline.reloadNow())}>
            {offline.state.fault === 'incomplete' ? t.offline.actions.repair : t.offline.actions.retry}
          </button>
        )}
      </div>
    </div>
  );
}

/** Settings → Offline use: every fact on its own row, and the manual actions. */
export function OfflineSettingsSection() {
  const { t, f } = useI18n();
  const offline = useOffline();
  const { state } = offline;
  const s = t.offline.settings;

  const files = (() => {
    if (state.support === 'insecure') return s.filesInsecure;
    if (state.support === 'unsupported') return s.filesUnsupported;
    if (state.support === 'development') return s.filesDevelopment;
    if (state.readiness === 'ready') return format(s.filesReady, { expected: String(state.expected ?? 0) });
    if (state.readiness === 'failed') {
      if (state.fault === 'incomplete') return format(s.filesFailedIncomplete, { missing: String(state.missing ?? 0), expected: String(state.expected ?? 0) });
      return state.fault === 'register' ? s.filesFailedRegister : s.filesFailedInstall;
    }
    return s.filesPreparing;
  })();
  const check =
    state.checkResult === 'offline' ? s.checkOffline : state.checkResult === 'failed' ? s.checkFailed : state.checkResult === 'installFailed' ? s.checkInstallFailed : state.checkedAt ? format(s.checked, { date: f.date(state.checkedAt) }) : s.neverChecked;
  const persistText = (() => {
    switch (offline.persist?.outcome) {
      case 'granted':
        return s.persistGranted;
      case 'already':
        return s.persistAlready;
      case 'denied':
        return s.persistDenied;
      case 'unsupported':
        return s.persistUnsupported;
      case 'error':
        return s.persistError;
      default:
        return s.persistNotAsked;
    }
  })();
  const supported = state.support === 'supported';

  return (
    <section className="card stack" aria-labelledby="set-offline" data-testid="offline-settings">
      <h2 id="set-offline" className="card__title">
        <WifiOff aria-hidden="true" />
        {s.title}
      </h2>
      <p>{s.intro}</p>
      <dl className="details">
        <div>
          <dt>{s.connection}</dt>
          <dd data-testid="offline-connection" data-value={state.connection}>
            {state.connection === 'online' ? s.online : s.offline}
            <p className="muted small">{s.connectionHint}</p>
          </dd>
        </div>
        <div>
          <dt>{s.files}</dt>
          <dd data-testid="offline-files" data-readiness={state.readiness} data-fault={state.fault ?? ''}>
            {files}
          </dd>
        </div>
        {supported && (
          <div>
            <dt>{s.controlled}</dt>
            <dd data-testid="offline-controlled" data-value={String(state.controlled)}>
              {state.controlled ? s.controlledYes : s.controlledNo}
            </dd>
          </div>
        )}
        <div>
          <dt>{s.build}</dt>
          <dd>
            <code data-testid="build-id">{offline.buildId}</code>
          </dd>
        </div>
        <div>
          <dt>{s.update}</dt>
          <dd data-testid="offline-update" data-value={state.update}>
            {state.update === 'none' ? s.updateNone : s.updateAvailable}
            <p className="muted small" data-testid="offline-check">
              {check}
            </p>
          </dd>
        </div>
      </dl>
      {supported && (
        <div className="button-row">
          <button type="button" className="button button--secondary" onClick={() => void offline.checkForUpdates()} data-testid="check-updates">
            <RefreshCw aria-hidden="true" />
            {t.offline.actions.check}
          </button>
          {state.readiness === 'failed' && state.fault === 'incomplete' && (
            <button type="button" className="button button--secondary" onClick={() => void offline.repair()} data-testid="repair-offline">
              {t.offline.actions.repair}
            </button>
          )}
        </div>
      )}
      <h3 className="card__subtitle">{s.persistTitle}</h3>
      <p data-testid="offline-persist" data-outcome={offline.persist?.outcome ?? 'none'}>
        {persistText}
      </p>
      <Notice>{s.limits}</Notice>
    </section>
  );
}
