import logoDark from '@paperloop/brand/logo/paperloop-horizontal-dark.svg?url';
import logoLight from '@paperloop/brand/logo/paperloop-logo.svg?url';
import {
  Boxes,
  Ellipsis,
  FileText,
  GitMerge,
  HardDrive,
  History,
  Layers,
  LayoutDashboard,
  ScanLine,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router';
import { useI18n } from '../i18n/I18nProvider.tsx';
import { lastWorkspace } from '../preferences.ts';
import type { WorkspaceRecord } from '../storage/db.ts';
import { useWorkspaces } from '../storage/queries.ts';
import { focusPageTitle } from '../ui/Page.tsx';
import { workspacePath } from './WorkspaceRoute.tsx';

const SECTIONS = ['inventory', 'history', 'documents', 'scanner', 'conflicts', 'more'] as const;

/** The workspace in the URL, or else the last one opened, if it still exists. */
function useActiveWorkspace(workspaces: readonly WorkspaceRecord[] | undefined) {
  const match = useMatch('/w/:workspaceId/*');
  const fromUrl = match?.params.workspaceId;
  const id = fromUrl ?? lastWorkspace();
  return { workspace: workspaces?.find((w) => w.id === id), section: match?.params['*'] ?? '' };
}

export function Shell() {
  const { t } = useI18n();
  const workspaces = useWorkspaces();
  const { workspace, section } = useActiveWorkspace(workspaces);
  const location = useLocation();
  const lastPath = useRef(location.pathname);

  // After client-side navigation, move focus to the new page title so screen
  // reader and keyboard users start at the top of the new content. Comparing
  // paths (not "first render") keeps the initial load, and StrictMode's
  // repeated effects, from stealing focus.
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    const fromHomeRedirect = lastPath.current === '/';
    lastPath.current = location.pathname;
    if (!fromHomeRedirect) focusPageTitle();
  }, [location.pathname]);

  const base = workspace ? workspacePath(workspace.id) : null;
  // `short` is the bottom-navigation label: five tabs share 320 px, so long
  // words are abbreviated there (the sidebar and page titles keep the full name).
  type NavItem = { to: string; label: string; short?: string; icon: LucideIcon; end?: boolean; mobile: boolean };
  const primary: NavItem[] = base
    ? [
        { to: base, label: t.nav.overview, icon: LayoutDashboard, end: true, mobile: true },
        { to: `${base}/inventory`, label: t.nav.inventory, icon: Boxes, mobile: true },
        { to: `${base}/documents`, label: t.nav.documents, short: t.nav.documentsShort, icon: FileText, mobile: true },
        { to: `${base}/conflicts`, label: t.nav.conflicts, icon: GitMerge, mobile: true },
        // On phones, History is one tap away under More.
        { to: `${base}/history`, label: t.nav.history, icon: History, mobile: false },
      ]
    : [];
  const planned: { to: string; label: string; icon: LucideIcon }[] = base ? [{ to: `${base}/scanner`, label: t.nav.scanner, icon: ScanLine }] : [];

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        {t.app.skipToContent}
      </a>

      <aside className="sidebar">
        <Brand />
        <WorkspaceSelect workspaces={workspaces} current={workspace} section={section} />
        <nav className="sidebar__nav" aria-label={t.nav.main}>
          {primary.length > 0 ? (
            <ul className="nav-list">
              {primary.map(({ to, label, icon: Icon, end }) => (
                <li key={to}>
                  <NavLink to={to} end={end ?? false} className="nav-link">
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          ) : (
            <p className="sidebar__hint">{t.nav.noWorkspace}</p>
          )}
          {planned.length > 0 && (
            <>
              <h2 className="sidebar__heading">{t.nav.plannedSection}</h2>
              <ul className="nav-list">
                {planned.map(({ to, label, icon: Icon }) => (
                  <li key={to}>
                    <NavLink to={to} className="nav-link nav-link--planned">
                      <Icon aria-hidden="true" />
                      <span>{label}</span>
                      <span className="badge badge--planned">{t.planned.badge}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ul className="nav-list sidebar__bottom">
            <li>
              <NavLink to="/workspaces" className="nav-link">
                <Layers aria-hidden="true" />
                <span>{t.nav.workspaces}</span>
              </NavLink>
            </li>
            <li>
              <NavLink to="/settings" className="nav-link">
                <Settings aria-hidden="true" />
                <span>{t.nav.settings}</span>
              </NavLink>
            </li>
          </ul>
        </nav>
        <p className="sidebar__local">
          <HardDrive aria-hidden="true" />
          <span>{t.app.localOnly}</span>
        </p>
      </aside>

      <header className="topbar">
        <Brand />
        <WorkspaceSelect workspaces={workspaces} current={workspace} section={section} compact />
      </header>

      <main id="main" className="main" tabIndex={-1}>
        <Outlet />
      </main>

      <nav className="bottom-nav" aria-label={t.nav.main}>
        <ul>
          {base ? (
            <>
              {primary.filter((item) => item.mobile).map(({ to, label, short, icon: Icon, end }) => (
                <li key={to}>
                  {/* The visible text is the accessible name (WCAG 2.5.3); the title shows the full word. */}
                  <NavLink to={to} end={end ?? false} className="bottom-nav__link" title={short ? label : undefined}>
                    <Icon aria-hidden="true" />
                    <span>{short ?? label}</span>
                  </NavLink>
                </li>
              ))}
              <li>
                <NavLink to={`${base}/more`} className="bottom-nav__link">
                  <Ellipsis aria-hidden="true" />
                  <span>{t.nav.more}</span>
                </NavLink>
              </li>
            </>
          ) : (
            <>
              <li>
                <NavLink to="/workspaces" className="bottom-nav__link">
                  <Layers aria-hidden="true" />
                  <span>{t.nav.workspaces}</span>
                </NavLink>
              </li>
              <li>
                <NavLink to="/settings" className="bottom-nav__link">
                  <Settings aria-hidden="true" />
                  <span>{t.nav.settings}</span>
                </NavLink>
              </li>
            </>
          )}
        </ul>
      </nav>
    </div>
  );
}

function Brand() {
  const { t } = useI18n();
  return (
    <Link to="/" className="brand">
      <img className="brand__logo brand__logo--light" src={logoLight} alt={t.app.name} width="176" height="35" />
      <img className="brand__logo brand__logo--dark" src={logoDark} alt={t.app.name} width="176" height="35" />
    </Link>
  );
}

interface WorkspaceSelectProps {
  readonly workspaces: readonly WorkspaceRecord[] | undefined;
  readonly current: WorkspaceRecord | undefined;
  readonly section: string;
  readonly compact?: boolean;
}

/** Switches workspace while staying in the same section (inventory, history, ...). */
function WorkspaceSelect({ workspaces, current, section, compact = false }: WorkspaceSelectProps) {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const id = useId();
  if (!workspaces) return null;

  const collator = new Intl.Collator(locale);
  const options = workspaces
    .filter((w) => !w.archived || w.id === current?.id)
    .sort((a, b) => collator.compare(a.name, b.name));

  // With no workspace to choose, the Workspaces nav item is the way forward.
  if (options.length === 0) return null;

  const first = section.split('/')[0] ?? '';
  const keep = (SECTIONS as readonly string[]).includes(first) ? first : '';

  return (
    <div className={`workspace-select${compact ? ' workspace-select--compact' : ''}`}>
      <label htmlFor={id} className={compact ? 'sr-only' : 'workspace-select__label'}>
        {t.nav.workspaceSelect}
      </label>
      <select
        id={id}
        value={current?.id ?? ''}
        onChange={(event) => navigate(workspacePath(event.target.value, keep))}
      >
        {!current && (
          <option value="" disabled>
            {t.nav.workspaceSelect}
          </option>
        )}
        {options.map((w) => (
          <option key={w.id} value={w.id}>
            {w.archived ? `${w.name} (${t.workspaces.archivedBadge})` : w.name}
          </option>
        ))}
      </select>
      {!compact && (
        <Link className="workspace-select__manage" to="/workspaces">
          {t.nav.manageWorkspaces}
        </Link>
      )}
    </div>
  );
}
