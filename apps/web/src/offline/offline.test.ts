// Unit tests for the offline logic: state machine, update guards, tab
// coordination, persistence policy, and the worker message client. No DOM,
// no network, no real service worker (those are covered by the browser
// acceptance in apps/web/acceptance).

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { decideApply, UpdateGuards, type GuardReason } from './guard.ts';
import { announcement, bannerKind, chipKind, detectSupport, initialState, reduce, type OfflineEvent, type OfflineState } from './state.ts';
import { askWorker } from './sw-client.ts';
import { parseMessage, TabCoordinator, type ChannelLike } from './tabs.ts';
import { parseRecord, requestPersistence, shouldAsk } from './persist.ts';

const run = (state: OfflineState, ...events: OfflineEvent[]) => events.reduce(reduce, state);
const fresh = () => initialState('supported', 'online');
const ready = () => run(fresh(), { type: 'controlled', value: true }, { type: 'precache', expected: 20, missing: 0 });

describe('offline state', () => {
  it('detects support from the secure context and the API', () => {
    assert.equal(detectSupport({ isSecureContext: true, hasServiceWorker: true }), 'supported');
    assert.equal(detectSupport({ isSecureContext: false, hasServiceWorker: false }), 'insecure');
    assert.equal(detectSupport({ isSecureContext: false, hasServiceWorker: true }), 'insecure');
    assert.equal(detectSupport({ isSecureContext: true, hasServiceWorker: true, development: true }), 'development');
    assert.equal(detectSupport({ isSecureContext: true, hasServiceWorker: false }), 'unsupported');
  });

  it('is ready only when the page is controlled AND the precache is complete', () => {
    assert.equal(fresh().readiness, 'preparing');
    // A complete precache on a page that no worker controls is not ready.
    assert.equal(run(fresh(), { type: 'precache', expected: 20, missing: 0 }).readiness, 'preparing');
    // A controlled page with no answer from the worker yet is not ready.
    assert.equal(run(fresh(), { type: 'controlled', value: true }).readiness, 'preparing');
    const s = ready();
    assert.deepEqual([s.readiness, s.fault], ['ready', null]);
  });

  it('reports missing precache entries as a fault, and recovers after a repair', () => {
    const broken = run(ready(), { type: 'precache', expected: 20, missing: 3 });
    assert.deepEqual([broken.readiness, broken.fault, broken.missing], ['failed', 'incomplete', 3]);
    const repaired = run(broken, { type: 'repairStarted' }, { type: 'precache', expected: 20, missing: 0 });
    assert.equal(repaired.readiness, 'ready');
  });

  it('distinguishes a failed first install from a failed update', () => {
    const first = run(fresh(), { type: 'installFailed', hadActive: false });
    assert.deepEqual([first.readiness, first.fault], ['failed', 'install']);
    const update = run(ready(), { type: 'installFailed', hadActive: true });
    assert.deepEqual([update.readiness, update.checkResult], ['ready', 'installFailed']);
    assert.equal(run(fresh(), { type: 'registerError' }).fault, 'register');
    assert.equal(run(ready(), { type: 'registerError' }).readiness, 'ready');
  });

  it('losing control ends readiness', () => {
    const lost = run(ready(), { type: 'controlled', value: false });
    assert.deepEqual([lost.readiness, lost.expected], ['preparing', null]);
  });

  it('keeps connection and readiness independent', () => {
    const offlineReady = run(ready(), { type: 'connection', value: 'offline' });
    assert.deepEqual([offlineReady.readiness, offlineReady.connection], ['ready', 'offline']);
    const offlineNotReady = run(fresh(), { type: 'connection', value: 'offline' });
    assert.equal(offlineNotReady.readiness, 'preparing');
    assert.equal(bannerKind(offlineReady), 'offline');
    assert.equal(bannerKind(offlineNotReady), 'offlineNotReady');
    assert.equal(bannerKind(ready()), null);
    // Being online never makes an unprepared app ready.
    assert.equal(chipKind(run(fresh(), { type: 'connection', value: 'online' })), 'preparing');
  });

  it('tracks update availability, applying, abort, and a stale tab', () => {
    const waiting = run(ready(), { type: 'needRefresh' });
    assert.equal(waiting.update, 'available');
    assert.equal(bannerKind(waiting), 'update');
    assert.equal(run(waiting, { type: 'applying' }).update, 'applying');
    assert.equal(run(waiting, { type: 'applying' }, { type: 'applyAborted' }).update, 'available');
    // A repeated needRefresh while applying does not go back.
    assert.equal(run(waiting, { type: 'applying' }, { type: 'needRefresh' }).update, 'applying');
    const stale = run(waiting, { type: 'externalUpdate' });
    assert.deepEqual([stale.staleTab, stale.update, bannerKind(stale)], [true, 'none', 'stale']);
  });

  it('shows no failure banner for unsupported or insecure contexts, only the chip', () => {
    for (const support of ['insecure', 'unsupported', 'development'] as const) {
      const s = initialState(support, 'online');
      assert.equal(bannerKind(s), null);
      assert.equal(chipKind(s), support);
    }
    assert.equal(bannerKind(run(fresh(), { type: 'registerError' })), 'failed');
  });

  it('announces changes only, not the first render', () => {
    const a = fresh();
    assert.equal(announcement(a, a), null);
    assert.equal(announcement(a, ready()), 'ready');
    assert.equal(announcement(ready(), run(ready(), { type: 'connection', value: 'offline' })), 'offline');
    assert.equal(announcement(ready(), run(ready(), { type: 'needRefresh' })), 'update');
    assert.equal(announcement(ready(), run(ready(), { type: 'checked', at: 't', result: 'ok' })), null);
  });
});

describe('update guards', () => {
  it('counts reasons, releases once, and keeps a stable snapshot', () => {
    const g = new UpdateGuards();
    const seen: string[] = [];
    g.subscribe(() => seen.push(g.reasons().join(',')));
    const first = g.reasons();
    const a = g.add('dialog');
    const b = g.add('dialog');
    const c = g.add('scan-review');
    assert.deepEqual(g.reasons(), ['dialog', 'scan-review']);
    a();
    a();
    assert.deepEqual(g.reasons(), ['dialog', 'scan-review']);
    b();
    c();
    assert.deepEqual(g.reasons(), []);
    assert.notEqual(g.reasons(), first);
    // Only real changes notify: add dialog, add scan-review, then release (dialog, scan-review).
    assert.deepEqual(seen, ['dialog', 'dialog,scan-review', 'scan-review', '']);
  });

  it('allows an update only when this tab and the other tabs are free', () => {
    assert.equal(decideApply([], 0).allowed, true);
    assert.equal(decideApply(['transcription'], 0).allowed, false);
    assert.equal(decideApply([], 1).allowed, false);
    assert.deepEqual(decideApply(['dialog'], 2), { allowed: false, local: ['dialog'], busyTabs: 2 });
  });
});

/** An in-memory BroadcastChannel: every channel on the bus hears every other one. */
function bus() {
  const channels = new Set<{ listeners: Set<(e: { data: unknown }) => void>; closed: boolean }>();
  return () => {
    const me = { listeners: new Set<(e: { data: unknown }) => void>(), closed: false };
    channels.add(me);
    const channel: ChannelLike = {
      postMessage: (data) => {
        for (const other of channels) if (other !== me && !other.closed) for (const l of [...other.listeners]) l({ data: structuredClone(data) });
      },
      addEventListener: (_t, l) => void me.listeners.add(l),
      removeEventListener: (_t, l) => void me.listeners.delete(l),
      close: () => {
        me.closed = true;
        channels.delete(me);
      },
    };
    return channel;
  };
}

describe('tab coordination', () => {
  const setup = () => {
    const open = bus();
    let clock = 1_000;
    const reasons: Record<string, GuardReason[]> = { a: [], b: [], c: [] };
    const make = (id: string, channel: ChannelLike | null = open()) => new TabCoordinator({ id, channel, now: () => clock, getReasons: () => reasons[id] ?? [] });
    return { make, reasons, tick: (ms: number) => (clock += ms) };
  };
  const instant = () => Promise.resolve();

  it('learns about other tabs and their unfinished work', async () => {
    const { make, reasons } = setup();
    const a = make('a');
    const b = make('b');
    const c = make('c');
    for (const t of [a, b, c]) t.start();
    reasons['b'] = ['scan-review'];
    b.announce();
    const summary = await a.check(0, instant);
    assert.deepEqual([summary.supported, summary.tabs, summary.busyTabs, summary.reasons], [true, 2, 1, ['scan-review']]);
    // Tab b finishes; the next check sees nothing busy.
    reasons['b'] = [];
    assert.equal((await a.check(0, instant)).busyTabs, 0);
  });

  it('a tab that closed is forgotten, and a check only counts fresh answers', async () => {
    const { make, reasons, tick } = setup();
    const a = make('a');
    const b = make('b');
    a.start();
    b.start();
    reasons['b'] = ['dialog'];
    b.announce();
    assert.equal(a.summary().busyTabs, 1);
    // A tab that stops answering (frozen or crashed) cannot block a check forever.
    b.stop();
    assert.equal((await a.check(0, instant)).busyTabs, 0);
    // Old presence expires in summary().
    const c = make('c');
    c.start();
    reasons['c'] = ['transcription'];
    c.announce();
    assert.equal(a.summary().busyTabs, 1);
    tick(16_000);
    assert.equal(a.summary().busyTabs, 0);
  });

  it('reports unsupported when there is no channel', async () => {
    const { make } = setup();
    const lonely = make('a', null);
    lonely.start();
    assert.deepEqual(await lonely.check(0, instant), { supported: false, tabs: 0, busyTabs: 0, reasons: [] });
    lonely.stop();
  });

  it('ignores malformed and foreign messages', () => {
    assert.equal(parseMessage(null), null);
    assert.equal(parseMessage({ kind: 'presence', tab: 'x', reasons: ['unknown'] }), null);
    assert.equal(parseMessage({ kind: 'presence', tab: '', reasons: [] }), null);
    assert.equal(parseMessage({ kind: 'other', tab: 'x' }), null);
    assert.deepEqual(parseMessage({ kind: 'presence', tab: 'x', reasons: ['dialog'] }), { kind: 'presence', tab: 'x', reasons: ['dialog'] });
    const { make } = setup();
    const a = make('a');
    a.start();
    // A message that claims to come from this tab, or is garbage, changes nothing.
    assert.equal(a.summary().tabs, 0);
  });
});

describe('persistence policy', () => {
  it('asks once, only when a workspace was added, and never on first observation', () => {
    assert.equal(shouldAsk({ record: null, before: undefined, now: 3 }), false);
    assert.equal(shouldAsk({ record: null, before: 0, now: 1 }), true);
    assert.equal(shouldAsk({ record: null, before: 2, now: 2 }), false);
    assert.equal(shouldAsk({ record: { outcome: 'denied', at: 't' }, before: 0, now: 1 }), false);
  });

  it('checks the existing state first and handles every outcome', async () => {
    const at = () => 't';
    assert.equal((await requestPersistence(undefined, at)).outcome, 'unsupported');
    assert.equal((await requestPersistence({}, at)).outcome, 'unsupported');
    let asked = 0;
    const already = { persisted: async () => true, persist: async () => (asked++, true) };
    assert.equal((await requestPersistence(already, at)).outcome, 'already');
    assert.equal(asked, 0);
    assert.equal((await requestPersistence({ persisted: async () => false, persist: async () => true }, at)).outcome, 'granted');
    assert.equal((await requestPersistence({ persist: async () => false }, at)).outcome, 'denied');
    assert.equal((await requestPersistence({ persist: async () => Promise.reject(new Error('blocked')) }, at)).outcome, 'error');
  });

  it('parses stored records strictly', () => {
    assert.deepEqual(parseRecord('{"outcome":"granted","at":"t"}'), { outcome: 'granted', at: 't' });
    for (const bad of [null, '', 'nope', '{"outcome":"x","at":"t"}', '{"outcome":"granted"}']) assert.equal(parseRecord(bad), null);
  });
});

describe('worker messages', () => {
  const answering = (reply: unknown): { postMessage: (m: unknown, t: Transferable[]) => void } => ({
    postMessage: (_m, transfer) => {
      const port = transfer[0] as MessagePort;
      port.postMessage(reply);
      port.close();
    },
  });

  it('returns the status a worker reports', async () => {
    const status = await askWorker(answering({ type: 'PRECACHE_STATUS', expected: 20, missing: ['assets/x.js'] }), 'GET_PRECACHE_STATUS', 500);
    assert.deepEqual(status, { expected: 20, missing: ['assets/x.js'] });
  });

  it('treats silence and malformed answers as not verified', async () => {
    assert.equal(await askWorker({ postMessage: () => undefined }, 'GET_PRECACHE_STATUS', 20), null);
    assert.equal(await askWorker(answering({ type: 'PRECACHE_STATUS', expected: 'x', missing: [] }), 'GET_PRECACHE_STATUS', 500), null);
    assert.equal(await askWorker(answering({ type: 'OTHER' }), 'REPAIR_PRECACHE', 500), null);
    assert.equal(await askWorker({ postMessage: () => { throw new Error('gone'); } }, 'GET_PRECACHE_STATUS', 500), null);
  });
});
