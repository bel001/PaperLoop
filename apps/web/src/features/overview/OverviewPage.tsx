import { summarize } from '@paperloop/core';
import { Boxes, FileText, GitCommitVertical, GitMerge, PackageX, Plus, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { useDocuments, useRevisions } from '../../storage/queries.ts';
import { Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { RevisionList } from '../history/RevisionList.tsx';

/** Dashboard computed from the current revision only. No sample or invented numbers. */
export function OverviewPage() {
  const { t, f } = useI18n();
  const { workspace, current } = useWorkspaceView();
  const revisions = useRevisions(workspace.id);
  const documents = useDocuments(workspace.id);
  const summary = useMemo(() => summarize(current.state), [current]);
  const readOnly = workspace.archived === 1;
  const isEmpty = summary.activeItems + summary.archivedItems === 0;
  const base = workspacePath(workspace.id);

  return (
    <div className="page">
      <PageHeader eyebrow={t.overview.title} title={workspace.name} />
      {readOnly && <Notice tone="warning">{t.workspaces.archivedNotice}</Notice>}

      <ul className="stats">
        <li className="stat">
          <Boxes aria-hidden="true" />
          <span className="stat__label">{t.overview.activeItems}</span>
          <span className="stat__value" data-testid="stat-active">
            {f.number.format(summary.activeItems)}
          </span>
        </li>
        <li className={`stat${summary.lowStock.length > 0 ? ' stat--warning' : ''}`}>
          <TriangleAlert aria-hidden="true" />
          <span className="stat__label">{t.overview.lowStock}</span>
          <span className="stat__value">{f.number.format(summary.lowStock.length)}</span>
        </li>
        <li className={`stat${summary.outOfStock.length > 0 ? ' stat--error' : ''}`}>
          <PackageX aria-hidden="true" />
          <span className="stat__label">{t.overview.outOfStock}</span>
          <span className="stat__value">{f.number.format(summary.outOfStock.length)}</span>
        </li>
        <li className="stat">
          <GitCommitVertical aria-hidden="true" />
          <span className="stat__label">{t.overview.revision}</span>
          <span className="stat__value" data-testid="stat-revision">
            #{current.sequence}
          </span>
          <span className="stat__note">{format(t.overview.lastChange, { date: f.ago(current.createdAt) })}</span>
        </li>
      </ul>

      {isEmpty ? (
        <section className="card empty-state" aria-labelledby="ov-empty">
          <h2 id="ov-empty">{t.overview.emptyTitle}</h2>
          <p>{t.overview.emptyBody}</p>
          {!readOnly && (
            <Link className="button button--primary" to={`${base}/inventory?new=1`}>
              <Plus aria-hidden="true" />
              {t.overview.addFirst}
            </Link>
          )}
        </section>
      ) : (
        <div className="grid grid--2">
          <section className="card" aria-labelledby="ov-totals">
            <h2 id="ov-totals" className="card__title">
              {t.overview.totals}
            </h2>
            {summary.totalsByUnit.length === 0 ? (
              <p className="muted">{t.inventory.emptyFiltered}</p>
            ) : (
              <ul className="totals" data-testid="totals">
                {summary.totalsByUnit.map((total) => (
                  <li key={total.unit}>
                    <span className="totals__qty">{f.quantity(total.quantity, total.unit)}</span>
                    <span className="muted small">{f.count(t.workspaces.items, total.items)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="muted small">{t.overview.totalsNote}</p>
          </section>

          <section className="card" aria-labelledby="ov-low">
            <h2 id="ov-low" className="card__title">
              {t.overview.lowStockTitle}
            </h2>
            {summary.lowStock.length === 0 && summary.outOfStock.length === 0 ? (
              <p className="muted">{t.overview.lowStockEmpty}</p>
            ) : (
              <ul className="attention">
                {[...new Map([...summary.outOfStock, ...summary.lowStock].map((item) => [item.id, item])).values()].map((item) => (
                  <li key={item.id}>
                    <Link to={`${base}/inventory?q=${encodeURIComponent(item.name)}`}>{item.name}</Link>
                    <span className="muted small">
                      {item.minimum > 0
                        ? format(t.overview.atMinimum, { qty: f.quantity(item.quantity, item.unit), min: f.number.format(item.minimum) })
                        : f.quantity(item.quantity, item.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {documents && documents.checkouts.length > 0 && (
        <section className="card" aria-labelledby="ov-paper">
          <div className="card__header">
            <h2 id="ov-paper" className="card__title">
              <FileText aria-hidden="true" />
              {t.overview.paperTitle}
            </h2>
            <Link to={`${base}/documents`}>{t.overview.paperLink}</Link>
          </div>
          <p>
            {f.count(t.overview.paperOpen, documents.checkouts.filter((c) => c.status === 'open').length)} ·{' '}
            {f.count(t.overview.paperPending, documents.checkouts.filter((c) => c.status === 'submitted').length)}
          </p>
          {documents.checkouts.some((c) => c.status === 'submitted') && (
            <Link className="button button--secondary" to={`${base}/conflicts`}>
              <GitMerge aria-hidden="true" />
              {t.overview.reviewLink}
            </Link>
          )}
        </section>
      )}

      <section className="card" aria-labelledby="ov-recent">
        <div className="card__header">
          <h2 id="ov-recent" className="card__title">
            {t.overview.recent}
          </h2>
          <Link to={`${base}/history`}>{t.overview.allHistory}</Link>
        </div>
        {revisions ? <RevisionList revisions={revisions} currentId={current.id} limit={5} /> : <Loading />}
      </section>

      <p className="muted small">{t.overview.storage}</p>
    </div>
  );
}
