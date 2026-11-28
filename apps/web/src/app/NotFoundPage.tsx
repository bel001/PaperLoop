import { Link, useRouteError } from 'react-router';
import { useI18n } from '../i18n/I18nProvider.tsx';
import { PageHeader } from '../ui/Page.tsx';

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
  if (import.meta.env.DEV) console.error(error);
  return (
    <main className="fatal" id="main">
      <h1>{t.app.unexpected}</h1>
      <button type="button" className="button button--primary" onClick={() => window.location.reload()}>
        {t.app.reload}
      </button>
    </main>
  );
}
