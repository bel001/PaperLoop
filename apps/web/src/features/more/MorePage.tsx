import { ChevronRight, History, Layers, ScanLine, Settings, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { OfflineChip } from '../../offline/OfflineStatus.tsx';
import { PageHeader } from '../../ui/Page.tsx';

/** Mobile "More" tab: scanner, history, workspace management, and settings. */
export function MorePage() {
  const { t } = useI18n();
  const { workspace } = useWorkspaceView();
  const base = workspacePath(workspace.id);
  const links: { to: string; label: string; icon: LucideIcon }[] = [
    { to: `${base}/scanner`, label: t.nav.scanner, icon: ScanLine },
    { to: `${base}/history`, label: t.nav.history, icon: History },
    { to: '/workspaces', label: t.nav.workspaces, icon: Layers },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];
  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={t.nav.more} />
      <OfflineChip />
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
    </div>
  );
}
