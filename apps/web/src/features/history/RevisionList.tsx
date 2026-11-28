import type { Revision } from '@paperloop/core';
import { Link } from 'react-router';
import { workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { Badge } from '../../ui/Page.tsx';
import { GitMerge } from 'lucide-react';
import { shortId } from '../documents/lookup.ts';

interface RevisionListProps {
  /** All revisions of the workspace in ascending order (needed for "before" names). */
  readonly revisions: readonly Revision[];
  readonly currentId: string;
  /** Show only the newest N. */
  readonly limit?: number;
}

/** Newest-first list of revisions with a readable description of each change. */
export function RevisionList({ revisions, currentId, limit }: RevisionListProps) {
  const { t, f } = useI18n();
  const newestFirst = revisions
    .map((revision, index) => ({ revision, before: revisions[index - 1]?.state.items ?? {} }))
    .reverse()
    .slice(0, limit);

  return (
    <ol className="revision-list">
      {newestFirst.map(({ revision, before }) => (
        <li key={revision.id} className="revision-list__item">
          <div className="revision-list__marker" aria-hidden="true" />
          <div className="revision-list__body">
            <p className="revision-list__title">
              <Link to={workspacePath(revision.workspaceId, `history/${encodeURIComponent(revision.id)}`)}>
                {format(t.history.revision, { n: revision.sequence })}
              </Link>
              {revision.id === currentId && <Badge tone="current">{t.history.currentBadge}</Badge>}
            </p>
            <p className="revision-list__change">{f.operation(revision.operation, before, revision.state.items)}</p>
            {revision.operation.type === 'merge.applied' && (
              <p className="revision-list__note small">
                <GitMerge aria-hidden="true" className="inline-icon" /> {revision.operation.sources.map((s) => shortId(s.documentId)).join(' · ')}
              </p>
            )}
            {revision.operation.type === 'stock.adjusted' && revision.operation.note && (
              <p className="revision-list__note muted small">“{revision.operation.note}”</p>
            )}
            <p className="muted small">
              <time dateTime={revision.createdAt} title={f.date(revision.createdAt)}>
                {f.ago(revision.createdAt)}
              </time>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
