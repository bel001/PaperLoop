import type { DocumentStatus } from '@paperloop/core';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { Badge, type BadgeTone } from '../../ui/Page.tsx';
import { shortId } from './lookup.ts';

const TONES: Record<DocumentStatus, BadgeTone> = {
  open: 'planned',
  submitted: 'low',
  merged: 'ok',
  rejected: 'out',
  cancelled: 'archived',
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const { t } = useI18n();
  return <Badge tone={TONES[status]}>{t.documents.status[status]}</Badge>;
}

export function DocumentId({ id }: { id: string }) {
  return (
    <code className="doc-id" title={id}>
      {shortId(id)}
    </code>
  );
}
