// Stable, prefixed identifiers. IDs are generated outside the domain (by an
// injected IdGenerator) so that domain functions stay pure and deterministic.

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

export type WorkspaceId = Brand<string, 'WorkspaceId'>;
export type ItemId = Brand<string, 'ItemId'>;
export type RevisionId = Brand<string, 'RevisionId'>;
export type OperationId = Brand<string, 'OperationId'>;
export type DocumentId = Brand<string, 'DocumentId'>;
export type BranchId = Brand<string, 'BranchId'>;
export type BatchId = Brand<string, 'BatchId'>;

const PATTERNS = {
  workspace: /^ws_[A-Za-z0-9-]{6,64}$/,
  item: /^itm_[A-Za-z0-9-]{6,64}$/,
  revision: /^rev_[A-Za-z0-9-]{6,64}$/,
  operation: /^op_[A-Za-z0-9-]{6,64}$/,
  document: /^doc_[A-Za-z0-9-]{6,64}$/,
  branch: /^br_[A-Za-z0-9-]{6,64}$/,
  batch: /^bat_[A-Za-z0-9-]{6,64}$/,
} as const;

export const isWorkspaceId = (value: unknown): value is WorkspaceId =>
  typeof value === 'string' && PATTERNS.workspace.test(value);
export const isItemId = (value: unknown): value is ItemId => typeof value === 'string' && PATTERNS.item.test(value);
export const isRevisionId = (value: unknown): value is RevisionId =>
  typeof value === 'string' && PATTERNS.revision.test(value);
export const isOperationId = (value: unknown): value is OperationId =>
  typeof value === 'string' && PATTERNS.operation.test(value);

export const isDocumentId = (value: unknown): value is DocumentId =>
  typeof value === 'string' && PATTERNS.document.test(value);
export const isBranchId = (value: unknown): value is BranchId => typeof value === 'string' && PATTERNS.branch.test(value);
export const isBatchId = (value: unknown): value is BatchId => typeof value === 'string' && PATTERNS.batch.test(value);

export interface IdGenerator {
  workspace(): WorkspaceId;
  item(): ItemId;
  revision(): RevisionId;
  operation(): OperationId;
  document(): DocumentId;
  branch(): BranchId;
  batch(): BatchId;
}

/** Builds an IdGenerator from a source of unique tokens (e.g. crypto.randomUUID). */
export function createIdGenerator(token: () => string): IdGenerator {
  const make = (prefix: string) => {
    const value = `${prefix}_${token()}`;
    return value;
  };
  return {
    workspace: () => make('ws') as WorkspaceId,
    item: () => make('itm') as ItemId,
    revision: () => make('rev') as RevisionId,
    operation: () => make('op') as OperationId,
    document: () => make('doc') as DocumentId,
    branch: () => make('br') as BranchId,
    batch: () => make('bat') as BatchId,
  };
}

/** Deterministic generator for tests and reproducible examples. */
export function sequentialIdGenerator(seed = 'seq'): IdGenerator {
  let counter = 0;
  return createIdGenerator(() => `${seed}-${String(++counter).padStart(6, '0')}`);
}
