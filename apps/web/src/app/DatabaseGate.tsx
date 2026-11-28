import { DatabaseZap } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider.tsx';
import { db } from '../storage/client.ts';
import { toAppError, type AppError } from '../storage/errors.ts';
import { Loading, useDocumentTitle } from '../ui/Page.tsx';

/** Opens IndexedDB before rendering the app, and explains clearly if it cannot. */
export function DatabaseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'opening' | 'ready' | AppError>('opening');

  useEffect(() => {
    let live = true;
    db.open().then(
      () => live && setState('ready'),
      (error: unknown) => live && setState(toAppError(error)),
    );
    return () => {
      live = false;
    };
  }, []);

  if (state === 'opening') return <Loading />;
  if (state === 'ready') return children;
  return <FatalScreen error={state} />;
}

function FatalScreen({ error }: { error: AppError }) {
  const { t, f } = useI18n();
  useDocumentTitle(t.fatal.title);
  return (
    <main className="fatal" id="main">
      <DatabaseZap aria-hidden="true" className="fatal__icon" />
      <h1>{t.fatal.title}</h1>
      <p>{t.fatal.body}</p>
      <p className="fatal__code">
        {f.error(error)} <code>{error.code}</code>
      </p>
      <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
        {t.fatal.retry}
      </button>
    </main>
  );
}
