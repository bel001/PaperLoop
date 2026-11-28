import { useEffect } from 'react';
import { Outlet, useOutletContext, useParams } from 'react-router';
import { saveLastWorkspace } from '../preferences.ts';
import { useWorkspace, type WorkspaceView } from '../storage/queries.ts';
import { Loading } from '../ui/Page.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

/** Loads /w/:workspaceId and gives its live view to every nested page. */
export function WorkspaceRoute() {
  const { workspaceId } = useParams();
  const view = useWorkspace(workspaceId);
  const id = view?.workspace.id;

  useEffect(() => {
    if (id) saveLastWorkspace(id);
  }, [id]);

  if (view === undefined) return <Loading />;
  if (view === null) return <NotFoundPage />;
  return <Outlet context={view} />;
}

/** The current workspace and its current revision. Updates live, also across tabs. */
export const useWorkspaceView = () => useOutletContext<WorkspaceView>();

/** Base path of the current workspace, e.g. "/w/ws_123". */
export const workspacePath = (id: string, section = '') => `/w/${encodeURIComponent(id)}${section ? `/${section}` : ''}`;
