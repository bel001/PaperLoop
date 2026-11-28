import type { DocumentCheckout, Revision } from '@paperloop/core';
import { Link } from 'react-router';
import { workspacePath } from '../../app/WorkspaceRoute.tsx';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { shortId } from '../documents/lookup.ts';

const COL = 72;
const LANE = 26;
const PAD = 28;

interface Branch {
  readonly checkout: DocumentCheckout;
  readonly start: number;
  /** Sequence of the merge revision, or null if the branch is still open. */
  readonly end: number | null;
  readonly lane: number;
  /** Short label shared by the graph and the list: A, B, C, ... */
  readonly label: string;
}

const labelOf = (i: number): string =>
  i < 26 ? String.fromCharCode(65 + i) : `${labelOf(Math.floor(i / 26) - 1)}${String.fromCharCode(65 + (i % 26))}`;

/**
 * Git-style graph, horizontal so it scrolls on phones: the main line is the
 * digital history; each arc is a physical document leaving its base revision
 * and, once merged, joining the merge revision. A text list follows for
 * screen readers and for reading on small screens.
 */
export function BranchGraph({ workspaceId, revisions, checkouts }: { workspaceId: string; revisions: readonly Revision[]; checkouts: readonly DocumentCheckout[] }) {
  const { t } = useI18n();
  const seqOf = new Map(revisions.map((r) => [r.id, r.sequence]));
  const head = revisions.length - 1;
  const sorted = [...checkouts].sort((a, b) => a.baseSequence - b.baseSequence || (a.createdAt < b.createdAt ? -1 : 1));
  const laneEnds: number[] = [];
  const branches: Branch[] = sorted.map((checkout, index) => {
    const end = checkout.mergedRevisionId ? (seqOf.get(checkout.mergedRevisionId) ?? null) : null;
    const until = end ?? head + 1;
    let lane = laneEnds.findIndex((e) => e < checkout.baseSequence);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(until);
    } else laneEnds[lane] = until;
    return { checkout, start: checkout.baseSequence, end, lane, label: labelOf(index) };
  });
  const lanes = Math.max(1, laneEnds.length);
  const mainY = PAD + lanes * LANE + 8;
  const height = mainY + 36;
  const x = (seq: number) => PAD + seq * COL;
  const width = x(head + 1) + PAD;
  const merges = new Set(revisions.filter((r) => r.operation.type === 'merge.applied').map((r) => r.sequence));

  const stateText = (b: Branch) => {
    const s = b.checkout.status;
    if (b.end !== null) return format(s === 'rejected' ? t.graph.rejected : t.graph.merged, { n: b.end });
    return s === 'submitted' ? t.graph.pending : s === 'cancelled' ? t.graph.cancelled : t.graph.open;
  };

  return (
    <section className="card" aria-labelledby="graph-title">
      <h2 id="graph-title" className="card__title">
        {t.graph.title}
      </h2>
      <p className="muted small">{t.graph.description}</p>
      <div className="graph-wrap" tabIndex={0} aria-label={t.graph.title}>
        <svg className="branch-graph" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <line className="branch-graph__main" x1={x(0)} y1={mainY} x2={x(head)} y2={mainY} />
          {branches.map((b) => {
            const y = mainY - (b.lane + 1) * LANE;
            const x0 = x(b.start);
            const x1 = b.end !== null ? x(b.end) : x(head) + COL * 0.7;
            const d =
              b.end !== null
                ? `M ${x0} ${mainY} C ${x0} ${y}, ${x0} ${y}, ${x0 + 14} ${y} L ${x1 - 14} ${y} C ${x1} ${y}, ${x1} ${y}, ${x1} ${mainY}`
                : `M ${x0} ${mainY} C ${x0} ${y}, ${x0} ${y}, ${x0 + 14} ${y} L ${x1} ${y}`;
            return (
              <g key={b.checkout.documentId} className={`branch-graph__branch branch-graph__branch--${b.checkout.status}`}>
                <path d={d} />
                {b.end === null && <circle cx={x1} cy={y} r={5} />}
                <text x={(x0 + x1) / 2} y={y - 5} textAnchor="middle" className="branch-graph__label">
                  {b.label}
                </text>
              </g>
            );
          })}
          {revisions.map((r) => (
            <g key={r.id} className={`branch-graph__rev${merges.has(r.sequence) ? ' branch-graph__rev--merge' : ''}`}>
              <circle cx={x(r.sequence)} cy={mainY} r={merges.has(r.sequence) ? 7 : 5} />
              <text x={x(r.sequence)} y={mainY + 24} textAnchor="middle">
                #{r.sequence}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {branches.length === 0 ? (
        <p className="muted">{t.graph.empty}</p>
      ) : (
        <ul className="branch-list">
          {[...branches].reverse().map((b) => (
            <li key={b.checkout.documentId}>
              <Link to={`${workspacePath(workspaceId)}/documents/${encodeURIComponent(b.checkout.documentId)}`}>
                <span className="branch-list__label" aria-hidden="true">{b.label}</span>
                {format(t.graph.summary, { id: shortId(b.checkout.documentId), base: b.start, state: stateText(b) })}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
