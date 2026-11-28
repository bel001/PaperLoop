import { ChevronRight, FileText, GitMerge, Layers, ScanLine, Settings, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { Badge, PageHeader } from '../../ui/Page.tsx';

type Feature = 'documents' | 'scanner' | 'conflicts';
const ICONS: Record<Feature, LucideIcon> = { documents: FileText, scanner: ScanLine, conflicts: GitMerge };

/** Honest placeholder for a feature that does not exist yet: no fake actions. */
export function PlannedPage({ feature }: { feature: Feature }) {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const copy = t.planned[feature];
  const Icon = ICONS[feature];
  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={copy.title} />
      <section className="card planned">
        <Icon aria-hidden="true" className="planned__icon" />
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

/** Mobile "More" tab: planned sections plus workspace management and settings. */
export function MorePage() {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const base = workspacePath(workspace.id);
  const planned: { to: string; label: string; icon: LucideIcon }[] = [
    { to: `${base}/documents`, label: t.nav.documents, icon: FileText },
    { to: `${base}/scanner`, label: t.nav.scanner, icon: ScanLine },
    { to: `${base}/conflicts`, label: t.nav.conflicts, icon: GitMerge },
  ];
  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={t.nav.more} />
      <ul className="link-list">
        <li>
          <Link to="/workspaces">
            <Layers aria-hidden="true" />
            <span>{t.nav.workspaces}</span>
            <ChevronRight aria-hidden="true" className="link-list__chevron" />
          </Link>
        </li>
        <li>
          <Link to="/settings">
            <Settings aria-hidden="true" />
            <span>{t.nav.settings}</span>
            <ChevronRight aria-hidden="true" className="link-list__chevron" />
          </Link>
        </li>
      </ul>
      <h2 className="section-title">{t.nav.plannedSection}</h2>
      <ul className="link-list">
        {planned.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link to={to}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
              <Badge tone="planned">{t.planned.badge}</Badge>
              <ChevronRight aria-hidden="true" className="link-list__chevron" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
