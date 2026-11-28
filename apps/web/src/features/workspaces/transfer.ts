// Export to a downloaded file and read an import file. Validation of the
// contents happens in @paperloop/core (parseWorkspaceExport).

import { parseWorkspaceExport, type WorkspaceExport } from '@paperloop/core';
import type { AppError } from '../../storage/errors.ts';

/** Exports are a few KB per revision; anything this large is not one. */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

/** "Main warehouse" → "main-warehouse"; accents removed, ASCII only. */
export function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug || 'workspace';
}

export function exportFileName(data: WorkspaceExport): string {
  const current = data.revisions[data.revisions.length - 1];
  return `paperloop-${slugify(data.workspace.name)}-rev${current?.sequence ?? 0}.json`;
}

export function downloadExport(data: WorkspaceExport): string {
  const fileName = exportFileName(data);
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke later: some browsers start the download asynchronously.
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return fileName;
}

export type ImportRead = { ok: true; value: WorkspaceExport } | { ok: false; error: AppError };

/** Parses and fully validates file text (format, version, shape, chain, replay). */
export function parseImportText(text: string): ImportRead {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: { code: 'import.notJson' } };
  }
  const parsed = parseWorkspaceExport(json);
  return parsed.ok ? parsed : { ok: false, error: { code: parsed.error.code } };
}

export async function readImportFile(file: File, formatBytes: (n: number) => string): Promise<ImportRead> {
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: { code: 'import.tooLarge', details: { max: formatBytes(MAX_IMPORT_BYTES) } } };
  return parseImportText(await file.text());
}
