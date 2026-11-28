// Interactive CONCEPT simulation for the marketing site.
//
// This is not OCR and not the production merge engine. It is a small,
// deterministic model of the reference scenario (10 boxes, two paper
// branches) used only to explain the idea. It must stay independent of the
// future domain engine in packages/core.

export const MIN_REQUEST = 0;
export const MAX_REQUEST = 20;

export type Branch = 'a' | 'b';
export type Phase = 'editing' | 'scanned' | 'merged';
export type Resolution = 'automatic' | 'manual';
export type AllocationError = 'notWholeNumber' | 'negative' | 'exceedsRequestA' | 'exceedsRequestB' | 'exceedsStock';

export interface Quantities {
  readonly a: number;
  readonly b: number;
}

export interface Revision {
  readonly id: 'V2';
  readonly parent: 'V1';
  readonly sources: readonly ['DOC-A', 'DOC-B'];
  readonly applied: Quantities;
  readonly remaining: number;
  readonly resolution: Resolution;
}

export interface DemoState {
  readonly stock: number;
  readonly requests: Quantities;
  readonly phase: Phase;
  readonly allocation: Quantities;
  readonly revision: Revision | null;
}

export interface Evaluation {
  readonly total: number;
  readonly shortage: number;
  readonly conflict: boolean;
}

export const INITIAL_STATE: DemoState = {
  stock: 10,
  requests: { a: 7, b: 6 },
  phase: 'editing',
  allocation: { a: 0, b: 0 },
  revision: null,
};

/** Clamps a user-entered request to a whole number in [MIN_REQUEST, MAX_REQUEST]. */
export function clampRequest(value: number): number {
  if (!Number.isFinite(value)) return MIN_REQUEST;
  return Math.min(MAX_REQUEST, Math.max(MIN_REQUEST, Math.trunc(value)));
}

export function evaluate(stock: number, requests: Quantities): Evaluation {
  const total = requests.a + requests.b;
  const shortage = Math.max(0, total - stock);
  return { total, shortage, conflict: shortage > 0 };
}

/** Edits a request while the documents are still on paper (before scanning). */
export function setRequest(state: DemoState, branch: Branch, value: number): DemoState {
  if (state.phase !== 'editing') return state;
  return { ...state, requests: { ...state.requests, [branch]: clampRequest(value) } };
}

/**
 * Proportional starting point for a manual allocation: each branch gets its
 * share of the stock, rounded down, and the remainder goes to the larger
 * request (branch A on ties). Always valid.
 */
export function suggestAllocation(stock: number, requests: Quantities): Quantities {
  const { total } = evaluate(stock, requests);
  if (total <= stock) return requests;
  const a = Math.floor((requests.a * stock) / total);
  const b = Math.floor((requests.b * stock) / total);
  const left = stock - a - b;
  return requests.a >= requests.b ? { a: a + left, b } : { a, b: b + left };
}

/** "Scans" both documents: the requests become fixed and are evaluated. */
export function scan(state: DemoState): DemoState {
  if (state.phase !== 'editing') return state;
  return { ...state, phase: 'scanned', allocation: suggestAllocation(state.stock, state.requests) };
}

export function validateAllocation(stock: number, requests: Quantities, allocation: Quantities): AllocationError[] {
  const errors: AllocationError[] = [];
  if (!Number.isInteger(allocation.a) || !Number.isInteger(allocation.b)) errors.push('notWholeNumber');
  if (allocation.a < 0 || allocation.b < 0) errors.push('negative');
  if (allocation.a > requests.a) errors.push('exceedsRequestA');
  if (allocation.b > requests.b) errors.push('exceedsRequestB');
  if (allocation.a + allocation.b > stock) errors.push('exceedsStock');
  return errors;
}

export function setAllocation(state: DemoState, branch: Branch, value: number): DemoState {
  if (state.phase !== 'scanned') return state;
  return { ...state, allocation: { ...state.allocation, [branch]: value } };
}

const revision = (stock: number, applied: Quantities, resolution: Resolution): Revision => ({
  id: 'V2',
  parent: 'V1',
  sources: ['DOC-A', 'DOC-B'],
  applied,
  remaining: stock - applied.a - applied.b,
  resolution,
});

/** Automatic merge: only allowed when the scanned requests do not conflict. */
export function merge(state: DemoState): DemoState {
  if (state.phase !== 'scanned' || evaluate(state.stock, state.requests).conflict) return state;
  return { ...state, phase: 'merged', revision: revision(state.stock, state.requests, 'automatic') };
}

/** Manual resolution: only allowed for a conflict with a valid allocation. */
export function resolve(state: DemoState): DemoState {
  if (state.phase !== 'scanned' || !evaluate(state.stock, state.requests).conflict) return state;
  if (validateAllocation(state.stock, state.requests, state.allocation).length > 0) return state;
  return { ...state, phase: 'merged', revision: revision(state.stock, state.allocation, 'manual') };
}

export function reset(): DemoState {
  return INITIAL_STATE;
}
