import type { WorkspaceId } from '@paperloop/core';
import { useCallback } from 'react';
import { format } from '../../i18n/dictionary.ts';
import { useI18n } from '../../i18n/I18nProvider.tsx';
import { repository } from '../../storage/client.ts';
import { useToast } from '../../ui/Toasts.tsx';
import { downloadExport } from './transfer.ts';

/** Exports a workspace (read in one transaction) and downloads it as JSON. */
export function useExportWorkspace() {
  const { t, f } = useI18n();
  const toast = useToast();
  return useCallback(
    async (id: WorkspaceId) => {
      const result = await repository.exportWorkspace(id);
      if (!result.ok) {
        toast(f.error(result.error), 'error');
        return;
      }
      const file = downloadExport(result.value);
      toast(format(t.workspaces.toastExported, { file }));
    },
    [t, f, toast],
  );
}
