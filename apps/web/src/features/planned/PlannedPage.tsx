import { ChevronRight, History, Layers, ScanLine, Settings, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { Badge, PageHeader } from '../../ui/Page.tsx';

/** Honest placeholder for a feature that does not exist yet: no fake actions. */
export function PlannedPage({ feature }: { feature: 'scanner' }) {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const copy = t.planned[feature];
  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={copy.title} />
      <section className="card planned">
        <ScanLine aria-hidden="true" className="planned__icon" />
        <Badge tone="planned">{t.planned.badge}</Badge>
        <p>{copy.body}</p>
        <p className="muted">{copy.phase}</p>
      </section>
      <Link className="button button--secondary" to={workspacePath(workspace.id)}>
        {t.planned.back}
      </Link>
    </div>
  );
}

/** Mobile "More" tab: history, workspace management, settings, and the planned scanner. */
export function MorePage() {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const base = workspacePath(workspace.id);
  const links: { to: string; label: string; icon: LucideIcon }[] = [
    { to: `${base}/history`, label: t.nav.history, icon: History },
    { to: '/workspaces', label: t.nav.workspaces, icon: Layers },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];
  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={t.nav.more} />
      <ul className="link-list">
        {links.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
              <ChevronRight aria-hidden="true" className="link-list__chevron" />
            </Link>
          </li>
        ))}
      </ul>
      <h2 className="section-title">{t.nav.plannedSection}</h2>
      <ul className="link-list">
        <li>
          <Link to={`${base}/scanner`}>
            <ScanLine aria-hidden="true" />
            <span>{t.nav.scanner}</span>
            <Badge tone="planned">{t.planned.badge}</Badge>
            <ChevronRight aria-hidden="true" className="link-list__chevron" />
          </Link>
        </li>
      </ul>
    </div>
  );
}
