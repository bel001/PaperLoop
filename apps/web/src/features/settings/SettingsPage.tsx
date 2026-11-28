import { Download, HardDrive } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTheme } from '../../app/theme.tsx';
import { format, LOCALE_NAMES, LOCALES } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { lastWorkspace, type ThemePreference } from '../../preferences.ts';
import { useOffline } from '../../offline/OfflineProvider.tsx';
import { OfflineSettingsSection } from '../../offline/OfflineStatus.tsx';
import { useWorkspaces } from '../../storage/queries.ts';
import { Notice, PageHeader } from '../../ui/Page.tsx';
import { useExportWorkspace } from '../workspaces/useExportWorkspace.ts';

interface StorageInfo {
  readonly usage: number | null;
  readonly quota: number | null;
  readonly persisted: boolean | null;
}

/** Reads what the browser reports. Each API is optional. */
async function readStorageInfo(): Promise<StorageInfo> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  const estimate = await storage?.estimate?.().catch(() => undefined);
  const persisted = await storage?.persisted?.().catch(() => null);
  return { usage: estimate?.usage ?? null, quota: estimate?.quota ?? null, persisted: persisted ?? null };
}

export function SettingsPage() {
  const { t, f, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const workspaces = useWorkspaces();
  const exportWorkspace = useExportWorkspace();
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const offline = useOffline();
  const persistDenied = offline.persist?.outcome === 'denied';

  useEffect(() => {
    let live = true;
    readStorageInfo().then((value) => live && setInfo(value));
    return () => {
      live = false;
    };
  }, [workspaces]);

  const last = workspaces?.find((w) => w.id === lastWorkspace());

  const requestPersist = async () => {
    await offline.askPersistence();
    setInfo(await readStorageInfo());
  };

  const themes: { value: ThemePreference; label: string }[] = [
    { value: 'system', label: t.settings.themeSystem },
    { value: 'light', label: t.settings.themeLight },
    { value: 'dark', label: t.settings.themeDark },
  ];

  return (
    <div className="page page--narrow">
      <PageHeader title={t.settings.title} />

      <section className="card stack" aria-labelledby="set-prefs">
        <h2 id="set-prefs" className="sr-only">
          {t.settings.language} · {t.settings.theme}
        </h2>
        <fieldset className="segmented">
          <legend>{t.settings.language}</legend>
          {LOCALES.map((code) => (
            <label key={code} className="segmented__option" lang={code}>
              <input type="radio" name="locale" value={code} checked={locale === code} onChange={() => setLocale(code)} />
              <span>{LOCALE_NAMES[code]}</span>
            </label>
          ))}
        </fieldset>
        <p className="muted small">{t.settings.languageHint}</p>
        <fieldset className="segmented">
          <legend>{t.settings.theme}</legend>
          {themes.map(({ value, label }) => (
            <label key={value} className="segmented__option">
              <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setTheme(value)} />
              <span>{label}</span>
            </label>
          ))}
        </fieldset>
      </section>

      <section className="card stack" aria-labelledby="set-storage">
        <h2 id="set-storage" className="card__title">
          <HardDrive aria-hidden="true" />
          {t.settings.storageTitle}
        </h2>
        <p>{t.settings.storageBody}</p>
        <p className="muted" data-testid="storage-usage">
          {info === null
            ? t.app.loading
            : info.usage !== null && info.quota !== null
              ? format(t.settings.usage, { used: f.bytes(info.usage), quota: f.bytes(info.quota) })
              : t.settings.usageUnknown}
        </p>
        {info?.persisted === true && <Notice>{t.settings.persisted}</Notice>}
        {info?.persisted === false && (
          <>
            <Notice tone="warning">{t.settings.notPersisted}</Notice>
            <button type="button" className="button button--secondary" onClick={requestPersist}>
              {t.settings.persistButton}
            </button>
            {persistDenied && (
              <p className="muted small" role="status">
                {t.settings.persistDenied}
              </p>
            )}
          </>
        )}
        <p>{t.settings.backupBody}</p>
        {last ? (
          <button type="button" className="button button--primary" onClick={() => exportWorkspace(last.id)}>
            <Download aria-hidden="true" />
            {t.settings.exportCurrent}: {last.name}
          </button>
        ) : (
          <p className="muted">{t.settings.exportNone}</p>
        )}
      </section>

      <OfflineSettingsSection />

      <section className="card stack" aria-labelledby="set-about">
        <h2 id="set-about" className="card__title">
          {t.settings.about}
        </h2>
        <p>{t.settings.aboutBody}</p>
        <p className="muted small">{t.app.phase}</p>
      </section>
    </div>
  );
}
