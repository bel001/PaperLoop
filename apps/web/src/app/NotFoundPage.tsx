import { Link, useRouteError } from 'react-router';
import { useI18n } from '../i18n/I18nProvider.tsx';
import { useOffline } from '../offline/OfflineProvider.tsx';
import { PageHeader } from '../ui/Page.tsx';

/** Browsers word a failed dynamic import differently. */
const CHUNK_ERROR = /dynamically imported module|importing a module script failed|loading chunk|unable to preload|failed to load module script/i;

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="page page--narrow">
      <PageHeader title={t.notFound.title} description={t.notFound.body} />
      <Link className="button button--primary" to="/workspaces">
        {t.notFound.back}
      </Link>
    </div>
  );
}

/** Rendered by the router when a page throws while rendering. */
export function RouteErrorPage() {
  const { t } = useI18n();
  const error = useRouteError();
  const { state } = useOffline();
  if (import.meta.env.DEV) console.error(error);
  const chunk = state.staleTab || CHUNK_ERROR.test(String((error as { message?: unknown } | null)?.message ?? error));
  return (
    <main className="fatal" id="main">
      <h1>{chunk ? t.offline.chunk : t.app.unexpected}</h1>
      <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
        {t.app.reload}
      </button>
    </main>
  );
}
