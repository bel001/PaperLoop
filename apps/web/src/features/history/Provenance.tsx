import type { MergeAppliedOperation, Revision } from '@paperloop/core';
import { Link } from 'react-router';
import { useWorkspaceView, workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { useRevisions } from '../../storage/queries.ts';
import { describeChange, describeOutcome } from '../documents/describe.ts';
import { EntryBadge, ScanDetails } from '../documents/ScanDetails.tsx';
import { DocumentId } from '../documents/shared.tsx';

/** Where every change of a merge revision came from: documents, branches, bases, original requests, and results. */
export function Provenance({ operation, revision }: { operation: MergeAppliedOperation; revision: Revision }) {
  const { t, f } = useI18n();
  const { workspace } = useWorkspaceView();
  const revisions = useRevisions(workspace.id);
  const seqOf = new Map((revisions ?? []).map((r) => [r.id, r.sequence]));
  const base = workspacePath(workspace.id);
  return (
    <section className="section" aria-labelledby="rev-provenance">
      <h2 id="rev-provenance" className="section-title">
        {t.provenance.title}
      </h2>
      <p className="muted small">{t.provenance.intro}</p>
      {operation.sources.map((source) => (
        <article key={source.documentId} className="card provenance" data-document={source.documentId}>
          <div className="provenance__head">
            <span>{t.provenance.document}</span>
            <Link to={`${base}/documents/${encodeURIComponent(source.documentId)}`}>
              <DocumentId id={source.documentId} />
            </Link>
            <EntryBadge method={source.entryMethod} />
          </div>
          <dl className="details details--compact">
            <div>
              <dt>{t.provenance.branch}</dt>
              <dd>
                <code className="break">{source.branchId}</code>
              </dd>
            </div>
            <div>
              <dt>{t.provenance.base}</dt>
              <dd>
                <Link to={`${base}/history/${encodeURIComponent(source.baseRevisionId)}`}>
                  {format(t.history.revision, { n: seqOf.get(source.baseRevisionId) ?? '?' })}
                </Link>
              </dd>
            </div>
            <div>
              <dt>{t.provenance.fingerprint}</dt>
              <dd>
                <code>{source.fingerprint}</code>
              </dd>
            </div>
            {source.note && (
              <div>
                <dt>{t.provenance.note}</dt>
                <dd>“{source.note}”</dd>
              </div>
            )}
          </dl>
          {source.changes.length === 0 ? (
            <p className="muted">{t.documents.noChanges}</p>
          ) : (
            <div className="table-wrap">
              <table className="table table--compact">
                <thead>
                  <tr>
                    <th scope="col">{t.inventory.colItem}</th>
                    <th scope="col">{t.provenance.written}</th>
                    <th scope="col">{t.provenance.result}</th>
                  </tr>
                </thead>
                <tbody>
                  {source.changes.map((change, i) => {
                    const item = revision.state.items[change.itemId];
                    const unit = item?.unit ?? 'unit';
                    return (
                      <tr key={i}>
                        <th scope="row" className="item-name">
                          {item?.name ?? change.itemId}
                        </th>
                        <td>{describeChange(change, unit, t, f)}</td>
                        <td>{source.outcomes[i] ? describeOutcome(change, source.outcomes[i], unit, t, f) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {source.scan && (
            <details className="provenance__scan">
              <summary>{t.provenance.scanTitle}</summary>
              <ScanDetails scan={source.scan} nameOf={(id) => revision.state.items[id]?.name ?? id} />
            </details>
          )}
        </article>
      ))}
    </section>
  );
}
