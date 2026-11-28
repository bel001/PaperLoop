import { listItems } from '@paperloop/core';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { useRevision } from '../../storage/queries.ts';
import { Badge, Loading, Notice, PageHeader } from '../../ui/Page.tsx';
import { stockStatus } from '../inventory/status.ts';
import { Provenance } from './Provenance.tsx';

/** A past (or the current) revision, strictly read-only. */
export function RevisionPage() {
  const { t, f, locale } = useI18n();
  const { workspace, current } = useWorkspaceView();
  const { revisionId } = useParams();
  const revision = useRevision(revisionId);
  const parent = useRevision(revision?.parentId ?? undefined);

  if (revision === undefined || (revision?.parentId && parent === undefined)) return <Loading />;
  if (revision === null || revision.workspaceId !== workspace.id) {
    return (
      <div className="page page--narrow">
        <PageHeader eyebrow={workspace.name} title={t.history.title} />
        <Notice tone="error">{t.history.notFound}</Notice>
        <Link className="button button--secondary" to={workspacePath(workspace.id, 'history')}>
          <ArrowLeft aria-hidden="true" />
          {t.history.title}
        </Link>
      </div>
    );
  }

  const isCurrent = revision.id === current.id;
  const collator = new Intl.Collator(locale, { numeric: true });
  const items = listItems(revision.state).sort((a, b) => collator.compare(a.name, b.name));
  const before = parent?.state.items ?? {};

  return (
    <div className="page">
      <PageHeader
        eyebrow={workspace.name}
        title={format(t.history.viewingTitle, { n: revision.sequence })}
        actions={
          <Link className="button button--secondary" to={workspacePath(workspace.id, 'history')}>
            <ArrowLeft aria-hidden="true" />
            {t.history.title}
          </Link>
        }
      />
      <Notice tone={isCurrent ? 'info' : 'warning'}>
        <p className="notice__title">
          {t.app.readOnly}
        </p>
        <p>{isCurrent ? t.history.viewingCurrent : format(t.history.viewingBody, { current: current.sequence })}</p>
        {!isCurrent && (
          <p>
            <Link to={workspacePath(workspace.id)}>{t.common.backToCurrent}</Link>
          </p>
        )}
      </Notice>

      <section className="card" aria-labelledby="rev-details">
        <h2 id="rev-details" className="card__title">
          {t.history.details}
        </h2>
        <dl className="details">
          <div>
            <dt>{t.history.operation}</dt>
            <dd>{f.operation(revision.operation, before, revision.state.items)}</dd>
          </div>
          {revision.operation.type === 'stock.adjusted' && revision.operation.note && (
            <div>
              <dt>{t.adjust.note}</dt>
              <dd>{revision.operation.note}</dd>
            </div>
          )}
          <div>
            <dt>{t.history.created}</dt>
            <dd>
              <time dateTime={revision.createdAt}>{f.date(revision.createdAt)}</time>
            </dd>
          </div>
          <div>
            <dt>{t.history.parent}</dt>
            <dd>
              {parent ? (
                <Link to={workspacePath(workspace.id, `history/${encodeURIComponent(parent.id)}`)}>
                  {format(t.history.revision, { n: parent.sequence })}
                </Link>
              ) : (
                t.history.parentNone
              )}
            </dd>
          </div>
          <div>
            <dt>{t.history.id}</dt>
            <dd>
              <code className="break">{revision.id}</code>
            </dd>
          </div>
          <div>
            <dt>{t.history.operationId}</dt>
            <dd>
              <code className="break">{revision.operationId}</code>
            </dd>
          </div>
        </dl>
      </section>

      {revision.operation.type === 'merge.applied' && <Provenance operation={revision.operation} revision={revision} />}

      <section aria-labelledby="rev-items" className="section">
        <h2 id="rev-items" className="section-title">
          {t.history.itemsAt}
        </h2>
        {items.length === 0 ? (
          <p className="empty">{t.inventory.emptyAll}</p>
        ) : (
          <div className="table-wrap">
            <table className="table table--snapshot">
              <thead>
                <tr>
                  <th scope="col">{t.inventory.colItem}</th>
                  <th scope="col">{t.inventory.colSku}</th>
                  <th scope="col" className="num">
                    {t.inventory.colQuantity}
                  </th>
                  <th scope="col">{t.inventory.colStatus}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const status = stockStatus(item, t);
                  return (
                    <tr key={item.id}>
                      <th scope="row" className="item-name">
                        {item.name}
                      </th>
                      <td>{item.sku ? <code>{item.sku}</code> : <span className="muted">{t.inventory.noSku}</span>}</td>
                      <td className="num qty">{f.quantity(item.quantity, item.unit)}</td>
                      <td>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
