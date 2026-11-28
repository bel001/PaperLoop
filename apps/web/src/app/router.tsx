import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { DocumentPage } from '../features/documents/DocumentPage.tsx';
import { DocumentsPage } from '../features/documents/DocumentsPage.tsx';
import { TranscribePage } from '../features/documents/TranscribePage.tsx';
import { HistoryPage } from '../features/history/HistoryPage.tsx';
import { RevisionPage } from '../features/history/RevisionPage.tsx';
import { InventoryPage } from '../features/inventory/InventoryPage.tsx';
import { OverviewPage } from '../features/overview/OverviewPage.tsx';
import { MorePage } from '../features/more/MorePage.tsx';
import { ReviewPage } from '../features/review/ReviewPage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { WorkspacesPage } from '../features/workspaces/WorkspacesPage.tsx';
import { lastWorkspace } from '../preferences.ts';
import { useWorkspaces } from '../storage/queries.ts';
import { Loading } from '../ui/Page.tsx';
import { NotFoundPage, RouteErrorPage } from './NotFoundPage.tsx';
import { Shell } from './Shell.tsx';
import { workspacePath, WorkspaceRoute } from './WorkspaceRoute.tsx';

// The scanner and its image-processing code load only when the page is opened.
const ScannerPage = lazy(() => import('../features/scanner/ScannerPage.tsx').then((m) => ({ default: m.ScannerPage })));

/** "/" opens the last workspace if it still exists and is active, else the list. */
function HomeRedirect() {
  const workspaces = useWorkspaces();
  if (!workspaces) return <Loading />;
  const last = workspaces.find((w) => w.id === lastWorkspace() && !w.archived);
  return <Navigate replace to={last ? workspacePath(last.id) : '/workspaces'} />;
}

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Shell />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <HomeRedirect /> },
      { path: 'workspaces', element: <WorkspacesPage /> },
      { path: 'settings', element: <SettingsPage /> },
      {
        path: 'w/:workspaceId',
        element: <WorkspaceRoute />,
        children: [
          { index: true, element: <OverviewPage /> },
          { path: 'inventory', element: <InventoryPage /> },
          { path: 'history', element: <HistoryPage /> },
          { path: 'history/:revisionId', element: <RevisionPage /> },
          { path: 'documents', element: <DocumentsPage /> },
          { path: 'documents/:documentId', element: <DocumentPage /> },
          { path: 'documents/:documentId/transcribe', element: <TranscribePage /> },
          {
            path: 'scanner',
            element: (
              <Suspense fallback={<Loading />}>
                <ScannerPage />
              </Suspense>
            ),
          },
          { path: 'conflicts', element: <ReviewPage /> },
          { path: 'more', element: <MorePage /> },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
