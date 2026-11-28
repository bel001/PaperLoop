import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Revision, ScanEvidence } from '@paperloop/core';
import { deriveTimeline } from './timeline.ts';

const rev = (id: string, sequence: number, createdAt: string) => ({ id: id as Revision['id'], sequence, createdAt });
const scan = { quality: 'good', source: 'camera' } as unknown as ScanEvidence;
const base = { createdAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z', baseSequence: 1, mergedRevisionId: null };

test('an open document only has its creation', () => {
  assert.deepEqual(deriveTimeline({ ...base, status: 'open' }, undefined, undefined), [{ kind: 'created', at: base.createdAt, baseSequence: 1 }]);
});

test('a scanned and merged document: created, received (with scan quality and source), merged', () => {
  const merge = rev('rev_m', 2, '2026-01-01T12:00:00.000Z');
  const events = deriveTimeline(
    { ...base, status: 'merged', mergedRevisionId: merge.id, updatedAt: merge.createdAt },
    { receivedAt: '2026-01-01T11:00:00.000Z', entryMethod: 'scan', scan },
    merge,
  );
  assert.deepEqual(events.map((e) => e.kind), ['created', 'received', 'merged']);
  assert.deepEqual(events[1], { kind: 'received', at: '2026-01-01T11:00:00.000Z', method: 'scan', quality: 'good', source: 'camera' });
  assert.deepEqual(events[2], { kind: 'merged', at: merge.createdAt, revisionId: merge.id, sequence: 2 });
});

test('a manual submission has no scan quality; a rejected document shows its revision', () => {
  const merge = rev('rev_r', 3, '2026-01-02T09:00:00.000Z');
  const events = deriveTimeline({ ...base, status: 'rejected', mergedRevisionId: merge.id }, { receivedAt: '2026-01-01T11:00:00.000Z', entryMethod: 'manual' }, merge);
  assert.deepEqual(events.map((e) => e.kind), ['created', 'received', 'rejected']);
  assert.equal(events[1]?.kind === 'received' && events[1].quality, null);
});

test('a submitted document waiting for review has no processing event', () => {
  const events = deriveTimeline({ ...base, status: 'submitted' }, { receivedAt: '2026-01-01T11:00:00.000Z', entryMethod: 'manual' }, undefined);
  assert.deepEqual(events.map((e) => e.kind), ['created', 'received']);
});

test('a cancelled document shows the cancellation date (its last update)', () => {
  const events = deriveTimeline({ ...base, status: 'cancelled', updatedAt: '2026-01-03T08:00:00.000Z' }, undefined, undefined);
  assert.deepEqual(events.at(-1), { kind: 'cancelled', at: '2026-01-03T08:00:00.000Z' });
});

test('a revision that is not the one named by the document is ignored (nothing is inferred)', () => {
  const other = rev('rev_other', 5, '2026-01-02T09:00:00.000Z');
  const events = deriveTimeline({ ...base, status: 'merged', mergedRevisionId: 'rev_m' as Revision['id'] }, undefined, other);
  assert.deepEqual(events.map((e) => e.kind), ['created']);
});

test('events with the same timestamp keep the lifecycle order', () => {
  const at = base.createdAt;
  const merge = rev('rev_m', 2, at);
  const events = deriveTimeline({ ...base, status: 'merged', mergedRevisionId: merge.id }, { receivedAt: at, entryMethod: 'manual' }, merge);
  assert.deepEqual(events.map((e) => e.kind), ['created', 'received', 'merged']);
});
