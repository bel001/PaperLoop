// Phase 04 properties P11–P17 (see .kiro/specs/physical-branch-merge-engine/design.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fc from 'fast-check';
import { canonicalJson } from './canonical.ts';
import { fingerprintOf, parseSubmission, payloadKey, receiveSubmission } from './documents.ts';
import { parseWorkspaceExport, remapExport } from './exchange.ts';
import { sequentialIdGenerator, type ItemId } from './ids.ts';
import { changeKey, planMerge, type Decision, type Decisions } from './merge.ts';
import type { DocumentChange } from './provenance.ts';
import { createWorld } from './test-world.ts';

const SEED = 20261204;
const RUNS = 200;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}

/** Per document, per item: an amount to withdraw (capped later), an addition, and optional field writes. */
const docArb = fc.record({
  withdraw: fc.array(fc.nat({ max: 30 }), { minLength: 4, maxLength: 4 }),
  add: fc.array(fc.nat({ max: 20 }), { minLength: 4, maxLength: 4 }),
});
const scenarioArb = fc.record({
  quantities: fc.array(fc.nat({ max: 40 }), { minLength: 1, maxLength: 4 }),
  docs: fc.array(docArb, { minLength: 1, maxLength: 4 }),
  /** For each (item, field), which document writes it (or -1 for none), and the value. */
  owners: fc.array(fc.record({ owner: fc.integer({ min: -1, max: 3 }), name: fc.constantFrom('Alpha', 'Beta', 'Gamma'), minimum: fc.nat({ max: 9 }) }), {
    minLength: 4,
    maxLength: 4,
  }),
  orderA: fc.array(fc.nat(), { minLength: 4, maxLength: 4 }),
  orderB: fc.array(fc.nat(), { minLength: 4, maxLength: 4 }),
});

type Scenario = typeof scenarioArb extends fc.Arbitrary<infer T> ? T : never;

/** Builds compatible change sets: withdrawals capped so their sum never exceeds the stock, fields with one writer. */
function compatibleChanges(s: Scenario, items: readonly ItemId[]): DocumentChange[][] {
  const used = items.map(() => 0);
  return s.docs.map((doc, d) => {
    const changes: DocumentChange[] = [];
    items.forEach((itemId, i) => {
      const room = s.quantities[i]! - used[i]!;
      const amount = Math.min(doc.withdraw[i]!, room);
      if (amount > 0) {
        used[i]! += amount;
        changes.push({ kind: 'withdraw', itemId, amount });
      }
      if (doc.add[i]! > 0) changes.push({ kind: 'add', itemId, amount: doc.add[i]! });
      const owner = s.owners[i]!;
      if (owner.owner === d) {
        changes.push({ kind: 'set', itemId, field: 'name', value: `${owner.name} ${i}` });
        changes.push({ kind: 'set', itemId, field: 'minimum', value: owner.minimum });
      }
    });
    return changes;
  });
}

const permutation = (n: number, keys: readonly number[]) =>
  [...Array(n).keys()].sort((a, b) => (keys[a] ?? 0) - (keys[b] ?? 0) || a - b);

function runScenario(s: Scenario, mode: 'batch' | number[]) {
  const w = createWorld('p11');
  const items = s.quantities.map((q, i) => w.newItem(`Item ${i}`, q));
  const base = w.head();
  const checkouts = s.docs.map(() => w.checkout(items, base));
  const changes = compatibleChanges(s, items);
  checkouts.forEach((c, i) => w.submit(c, changes[i]!));
  if (mode === 'batch') {
    const { revision, plan } = w.merge(checkouts.map((c) => c.documentId));
    assert.ok(revision, `compatible batch not ready: ${canonicalJson(plan.conflicts)} ${canonicalJson(plan.issues)}`);
  } else {
    for (const index of mode) {
      const { revision, plan } = w.merge([checkouts[index]!.documentId]);
      assert.ok(revision, `sequential merge not ready: ${canonicalJson(plan.conflicts)}`);
    }
  }
  return w.head().state;
}

test('P11: compatible documents give the same state in one batch or one by one in any order', () => {
  fc.assert(
    fc.property(scenarioArb, (s) => {
      const n = s.docs.length;
      const batch = runScenario(s, 'batch');
      const a = runScenario(s, permutation(n, s.orderA));
      const b = runScenario(s, permutation(n, s.orderB));
      assert.equal(canonicalJson(a), canonicalJson(batch));
      assert.equal(canonicalJson(b), canonicalJson(batch));
    }),
    { seed: SEED, numRuns: RUNS },
  );
});

const decisionArb = fc.oneof(
  fc.constant<Decision | null>(null),
  fc.constant<Decision>({ action: 'accept' }),
  fc.integer({ min: -2, max: 35 }).map<Decision>((amount) => ({ action: 'allocate', amount })),
  fc.integer({ min: 0, max: 35 }).map<Decision>((amount) => ({ action: 'allocate', amount, reason: 'Short' })),
  fc.constant<Decision>({ action: 'reject', reason: 'No' }),
);

test('P12 + P13: ready plans conserve stock and respect every bound; shortages always need decisions', () => {
  fc.assert(
    fc.property(
      fc.nat({ max: 30 }),
      fc.array(fc.record({ withdraw: fc.integer({ min: 1, max: 25 }), add: fc.nat({ max: 10 }), decision: decisionArb }), { minLength: 1, maxLength: 4 }),
      (stock, docs) => {
        const w = createWorld('p12');
        const item = w.newItem('Boxes', stock);
        const checkouts = docs.map(() => w.checkout([item]));
        checkouts.forEach((c, i) => {
          const changes: DocumentChange[] = [{ kind: 'withdraw', itemId: item, amount: docs[i]!.withdraw }];
          if (docs[i]!.add > 0) changes.push({ kind: 'add', itemId: item, amount: docs[i]!.add });
          w.submit(c, changes);
        });
        const ids = checkouts.map((c) => c.documentId);
        const requested = docs.reduce((sum, d) => sum + d.withdraw, 0);

        const undecided = w.plan(ids);
        assert.ok(undecided.ok);
        if (requested > stock) {
          assert.equal(undecided.value.ready, false);
          assert.ok(undecided.value.conflicts.some((c) => c.code.startsWith('stock.')));
        } else {
          assert.equal(undecided.value.ready, true);
        }

        const decisions: Record<string, Decision> = {};
        checkouts.forEach((c, i) => {
          const d = docs[i]!.decision;
          if (d) decisions[changeKey(c.documentId, 0)] = d;
        });
        const before = w.quantity(item)!;
        const { plan, revision } = w.merge(ids, decisions);
        if (!revision) {
          assert.equal(w.quantity(item), before);
          return;
        }
        let allocated = 0;
        let added = 0;
        plan.changes.forEach((ch) => {
          assert.ok(ch.outcome);
          if (ch.outcome.status === 'applied' && 'amount' in ch.outcome) {
            if (ch.change.kind === 'withdraw') {
              assert.ok(ch.outcome.amount >= 1 && ch.outcome.amount <= ch.change.amount);
              allocated += ch.outcome.amount;
            } else added += ch.outcome.amount;
          }
        });
        assert.ok(allocated <= before);
        assert.equal(w.quantity(item), before - allocated + added);
        assert.ok(w.quantity(item)! >= 0);
      },
    ),
    { seed: SEED, numRuns: RUNS },
  );
});

test('P14: equal payloads in any order and spacing have equal keys and fingerprints', () => {
  fc.assert(
    fc.property(fc.array(fc.nat({ max: 10 }), { minLength: 3, maxLength: 3 }), fc.array(fc.nat(), { minLength: 6, maxLength: 6 }), (amounts, order) => {
      const w = createWorld('p14');
      const items = [w.newItem('A', 5), w.newItem('B', 5), w.newItem('C', 5)];
      const c = w.checkout(items);
      const changes: DocumentChange[] = items.flatMap((itemId, i) => [
        ...(amounts[i]! > 0 ? [{ kind: 'withdraw' as const, itemId, amount: amounts[i]! }] : []),
        { kind: 'set' as const, itemId, field: 'name' as const, value: `Name ${i}` },
      ]);
      const shuffled = permutation(changes.length, order).map((i) => {
        const ch = changes[i]!;
        return ch.kind === 'set' && ch.field === 'name' ? { ...ch, value: `  ${ch.value.replace(' ', '   ')} ` } : ch;
      });
      const x = parseSubmission(c, w.payload(c, changes));
      const y = parseSubmission(c, w.payload(c, shuffled));
      assert.ok(x.ok && y.ok);
      assert.equal(payloadKey(x.value), payloadKey(y.value));
      assert.equal(fingerprintOf(x.value), fingerprintOf(y.value));
      w.submit(c, changes);
      const again = w.receive(c.documentId, w.payload(c, shuffled));
      assert.ok(again.ok && again.value.status === 'duplicate');
    }),
    { seed: SEED, numRuns: RUNS },
  );
});

test('P15: export v2, import as a copy, and export again keep states and outcomes', () => {
  fc.assert(
    fc.property(fc.nat({ max: 20 }), fc.array(fc.integer({ min: 1, max: 15 }), { minLength: 1, maxLength: 3 }), (stock, requests) => {
      const w = createWorld('p15');
      const item = w.newItem('Boxes', stock);
      const docs = requests.map(() => w.checkout([item]));
      docs.forEach((c, i) => w.submit(c, [{ kind: 'withdraw', itemId: item, amount: requests[i]! }]));
      // Fair share, rounded down, never above the request.
      const share = Math.floor(stock / docs.length);
      const decisions: Decisions = Object.fromEntries(
        docs.map((c, i) => [changeKey(c.documentId, 0), { action: 'allocate', amount: Math.min(share, requests[i]!), reason: 'Fair share' } as Decision]),
      );
      assert.ok(w.merge(docs.map((d) => d.documentId), decisions).revision);
      const parsed = parseWorkspaceExport(JSON.parse(JSON.stringify(w.exportAll())));
      assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.error));
      const copy = remapExport(parsed.value, sequentialIdGenerator('p15c'), 'Copy');
      const reparsed = parseWorkspaceExport(JSON.parse(JSON.stringify(copy)));
      assert.ok(reparsed.ok, JSON.stringify(!reparsed.ok && reparsed.error));
      assert.equal(canonicalJson(reparsed.value.revisions.map((r) => r.state)), canonicalJson(parsed.value.revisions.map((r) => r.state)));
      const outcomes = (e: typeof copy) =>
        e.revisions
          .flatMap((r) => (r.operation.type === 'merge.applied' ? r.operation.sources.map((s) => canonicalJson([s.changes, s.outcomes])) : []))
          .sort();
      assert.deepEqual(outcomes(reparsed.value), outcomes(parsed.value));
    }),
    { seed: SEED, numRuns: 100 },
  );
});

test('P16: planning never mutates its inputs', () => {
  fc.assert(
    fc.property(fc.nat({ max: 20 }), fc.array(fc.integer({ min: 1, max: 15 }), { minLength: 1, maxLength: 3 }), (stock, requests) => {
      const w = createWorld('p16');
      const item = w.newItem('Boxes', stock);
      const docs = requests.map(() => w.checkout([item]));
      docs.forEach((c, i) => w.submit(c, [{ kind: 'withdraw', itemId: item, amount: requests[i]! }, { kind: 'set', itemId: item, field: 'minimum', value: i }]));
      const entries = deepFreeze(docs.map((c) => ({ checkout: w.checkouts.get(c.documentId)!, submission: w.submissions.get(c.documentId)! })));
      const current = deepFreeze(structuredClone(w.head()));
      const snapshot = canonicalJson([entries, current]);
      const result = planMerge({ workspaceId: w.workspaceId, workspaceArchived: false, current, entries, decisions: deepFreeze({}) });
      assert.ok(result.ok);
      assert.equal(canonicalJson([entries, current]), snapshot);
    }),
    { seed: SEED, numRuns: RUNS },
  );
});

/** Small change sets, so equal and different contents both occur often. */
const changeSetArb = fc.record({
  withdraw: fc.nat({ max: 2 }),
  add: fc.nat({ max: 2 }),
  name: fc.constantFrom('', 'Alpha', '  Alpha ', 'Beta'),
  note: fc.constantFrom('', 'Shift 1', ' Shift   1 '),
});

test('P17: duplicates are decided by canonical content, never by the fingerprint', () => {
  fc.assert(
    fc.property(changeSetArb, changeSetArb, fc.constantFrom('forged-match', 'corrupted', 'intact'), (stored, incoming, fingerprintMode) => {
      const w = createWorld('p17');
      const item = w.newItem('Boxes', 10);
      const c = w.checkout([item]);
      const build = (s: typeof stored): DocumentChange[] => [
        ...(s.withdraw > 0 ? [{ kind: 'withdraw' as const, itemId: item, amount: s.withdraw }] : []),
        ...(s.add > 0 ? [{ kind: 'add' as const, itemId: item, amount: s.add }] : []),
        ...(s.name ? [{ kind: 'set' as const, itemId: item, field: 'name' as const, value: s.name }] : []),
      ];
      const first = w.submit(c, build(stored), stored.note);
      const checkout = w.checkouts.get(c.documentId)!;
      const input = w.payload(c, build(incoming), incoming.note);
      const parsedIncoming = parseSubmission(checkout, input);
      assert.ok(parsedIncoming.ok);
      // Forge the stored fingerprint: equal to the incoming one, or garbage.
      const fingerprint =
        fingerprintMode === 'forged-match' ? fingerprintOf(parsedIncoming.value) : fingerprintMode === 'corrupted' ? 'ffffffffffffffff' : first.submission.fingerprint;
      const result = receiveSubmission(checkout, { ...first.submission, fingerprint }, input, '2026-12-04T12:00:00.000Z');
      if (payloadKey(first.submission) === payloadKey(parsedIncoming.value)) {
        assert.ok(result.ok && result.value.status === 'duplicate', 'same content must be a duplicate');
      } else {
        assert.equal(result.ok ? result.value.status : result.error.code, 'submission.payloadMismatch', 'different content must be refused');
      }
    }),
    { seed: SEED, numRuns: RUNS },
  );
});
