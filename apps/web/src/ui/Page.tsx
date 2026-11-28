import { CircleAlert, Info, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useI18n } from '../i18n/I18nProvider.tsx';

/** Sets the document title as "Page · PaperLoop". */
export function useDocumentTitle(title: string) {
  const { t } = useI18n();
  useEffect(() => {
    document.title = title ? `${title} · ${t.app.name}` : t.app.name;
  }, [title, t.app.name]);
}

interface PageHeaderProps {
  readonly title: string;
  readonly eyebrow?: string;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
}

let titleFocusPending = false;

/**
 * Called after client-side navigation. Focuses the page title now, or, if
 * the page is still loading its data, as soon as its PageHeader mounts.
 */
export function focusPageTitle() {
  const title = document.querySelector<HTMLElement>('#main h1');
  if (title) {
    titleFocusPending = false;
    title.focus();
  } else {
    titleFocusPending = true;
  }
}

/** Page title block. The h1 takes focus after client-side navigation (see Shell). */
export function PageHeader({ title, eyebrow, description, actions }: PageHeaderProps) {
  useDocumentTitle(eyebrow ? `${title} · ${eyebrow}` : title);
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (titleFocusPending) {
      titleFocusPending = false;
      ref.current?.focus();
    }
  }, []);
  return (
    <header className="page-header">
      <div className="page-header__text">
        {eyebrow && <p className="page-header__eyebrow">{eyebrow}</p>}
        <h1 tabIndex={-1} ref={ref}>
          {title}
        </h1>
        {description && <p className="page-header__description">{description}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}

type Tone = 'info' | 'warning' | 'error';
const ICONS = { info: Info, warning: TriangleAlert, error: CircleAlert } as const;

export function Notice({ tone = 'info', children, role }: { tone?: Tone; children: ReactNode; role?: 'alert' | 'status' }) {
  const Icon = ICONS[tone];
  return (
    <div className={`notice notice--${tone}`} role={role}>
      <Icon aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export type BadgeTone = 'ok' | 'low' | 'out' | 'archived' | 'planned' | 'current' | 'imported';

export function Badge({ tone, children }: { tone: BadgeTone; children: ReactNode }) {
  return <span className={`badge badge--${tone}`}>{children}</span>;
}

export function Loading() {
  const { t } = useI18n();
  return (
    <p className="loading" role="status">
      {t.app.loading}
    </p>
  );
}
