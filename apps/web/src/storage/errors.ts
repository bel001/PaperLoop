import type { DocumentErrorCode, DomainErrorCode, ImportErrorCode, MergeErrorCode, ResolutionIssueCode } from '@paperloop/core';

export type StorageErrorCode =
  | 'revision.stale'
  | 'workspace.notFound'
  | 'workspace.exists'
  | 'workspace.archived'
  | 'workspace.nameEmpty'
  | 'workspace.nameTooLong'
  | 'workspace.notArchived'
  | 'workspace.confirmMismatch'
  | 'import.tooLarge'
  | 'merge.stale'
  | 'merge.notReady'
  | 'batch.notFound'
  | 'batch.notDraft'
  | 'storage.upgradeFailed'
  | 'storage.quotaExceeded'
  | 'storage.unavailable'
  | 'storage.failed';

/** Printing and scanning errors raised in the browser before anything is stored. */
export type ScanErrorCode =
  | 'qr.notFound'
  | 'qr.format'
  | 'qr.template'
  | 'qr.mismatch'
  | 'image.empty'
  | 'image.unsupported'
  | 'image.tooLarge'
  | 'geometry.degenerate'
  | 'pdf.tooManyItems'
  | 'pdf.linesMismatch'
  | 'pdf.failed'
  | 'app.chunkFailed';

export type AppErrorCode = DomainErrorCode | ImportErrorCode | StorageErrorCode | DocumentErrorCode | MergeErrorCode | ResolutionIssueCode | ScanErrorCode;

export interface AppError {
  readonly code: AppErrorCode;
  readonly details?: Readonly<Record<string, string | number>>;
}

/** Thrown inside a transaction to abort it with a typed error. */
export class AbortTransaction extends Error {
  readonly appError: AppError;
  constructor(appError: AppError) {
    super(appError.code);
    this.name = 'AbortTransaction';
    this.appError = appError;
  }
}

const UNAVAILABLE = new Set([
  'OpenFailedError',
  'DatabaseClosedError',
  'MissingAPIError',
  'InvalidStateError',
  'VersionError',
  'NotFoundError',
  'SecurityError',
]);

/** Maps Dexie/DOM errors to stable, translatable codes. */
export function toAppError(error: unknown): AppError {
  if (error instanceof AbortTransaction) return error.appError;
  const names = [
    (error as { name?: unknown })?.name,
    (error as { inner?: { name?: unknown } })?.inner?.name,
  ].filter((n): n is string => typeof n === 'string');
  if (names.some((n) => n === 'QuotaExceededError')) return { code: 'storage.quotaExceeded' };
  // A unique-index collision on [workspaceId+sequence] means another writer
  // committed the same sequence first.
  if (names.some((n) => n === 'ConstraintError')) return { code: 'revision.stale' };
  // A failed version upgrade is rolled back by IndexedDB: the old data is intact.
  if (names.some((n) => n === 'UpgradeError')) return { code: 'storage.upgradeFailed' };
  if (names.some((n) => UNAVAILABLE.has(n))) return { code: 'storage.unavailable' };
  return { code: 'storage.failed' };
}
