import { useWorkspaceView } from '../../app/WorkspaceRoute.tsx';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { useDocuments, useRevisions } from '../../storage/queries.ts';
import { Loading, PageHeader } from '../../ui/Page.tsx';
import { BranchGraph } from './BranchGraph.tsx';
import { RevisionList } from './RevisionList.tsx';

export function HistoryPage() {
  const { t } = useI18n();
  const { workspace, current } = useWorkspaceView();
  const revisions = useRevisions(workspace.id);
  const documents = useDocuments(workspace.id);
  return (
    <div className="page page--narrow">
      <PageHeader eyebrow={workspace.name} title={t.history.title} description={t.history.intro} />
      {!revisions || !documents ? (
        <Loading />
      ) : revisions.length === 0 ? (
        <p className="empty">{t.history.empty}</p>
      ) : (
        <>
          <BranchGraph workspaceId={workspace.id} revisions={revisions} checkouts={documents.checkouts} />
          <RevisionList revisions={revisions} currentId={current.id} />
        </>
      )}
    </div>
  );
}
