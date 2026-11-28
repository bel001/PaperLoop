# Design: Core Inventory Workspace (Phase 03)

## Packages

```
packages/core/src/
  ids.ts          branded IDs (ws_, itm_, rev_, op_) + IdGenerator interface
  quantity.ts     validateQuantity, MAX_QUANTITY (1e12, keeps sums safe)
  units.ts        UNIT_CODES, REASON_CODES (add/remove)
  inventory.ts    InventoryState, Item, Operation union, applyOperation (pure)
  revision.ts     Revision, createInitialRevision, createNextRevision
  summary.ts      totals per unit, low stock (pure, for the dashboard)
  exchange.ts     export document v1, parseWorkspaceExport (validate + replay)
  result.ts       Result<T, E> helpers
  index.ts
apps/web/src/
  storage/db.ts        Dexie schema (openDatabase(name) for tests)
  storage/repository.ts transactions: createWorkspace, commitOperation, import, ...
  storage/errors.ts     map Dexie/DOM errors → storage.* codes
  i18n/                 typed en/es dictionaries, provider, Intl helpers
  preferences/          locale + theme (localStorage)
  app/, features/, ui/  routes, screens, components
```

## Revision model

```ts
interface Revision {
  id: RevisionId;            // rev_<uuid>, immutable
  workspaceId: WorkspaceId;
  parentId: RevisionId | null;  // null only for sequence 0
  sequence: number;          // 0, 1, 2, ... per workspace
  createdAt: string;         // ISO 8601 UTC
  operation: Operation;      // the domain event that produced it
  state: InventoryState;     // full snapshot after the operation
}
```

Each revision stores both the snapshot and the event. A snapshot makes a revision directly inspectable, and lets future printed documents carry a self-contained base revision. Events make the chain verifiable, because the import replays them and compares the result with every snapshot. The current inventory is the snapshot of the revision that `workspace.currentRevisionId` points to. Inventory and pointer cannot diverge, because one atomic write updates both.

Operations: `workspace.initialized`, `item.created`, `item.updated`, `stock.adjusted` (signed delta, reason code, optional note), `item.archived`, `item.restored`. Workspace name and archive state are metadata, not inventory, so they do not create revisions.

## Dexie schema v1 (database `paperloop`)

| Table | Primary key | Indexes | Record |
| --- | --- | --- | --- |
| `workspaces` | `id` | `archived`, `updatedAt` | `{ id, name, createdAt, updatedAt, archived: 0/1, currentRevisionId, importedFrom? }` |
| `revisions` | `id` | `workspaceId`, `[workspaceId+sequence]` (unique) | `Revision` |

`commitOperation(workspaceId, expectedRevisionId, operation)` runs in `db.transaction('rw', workspaces, revisions)`:

1. Read the workspace. If it is missing, return `workspace.notFound`.
2. If `currentRevisionId !== expectedRevisionId`, return `revision.stale`.
3. Read the current revision and call `applyOperation`. A domain error aborts the transaction.
4. Add the next revision. The unique `[workspaceId+sequence]` index is a second guard against concurrent writes.
5. Update the pointer and `updatedAt`.

Any error throws inside the transaction, so IndexedDB rolls back every write. The UI reads with `useLiveQuery`, which Dexie 4 also refreshes across tabs.

Preferences live in `localStorage` (`paperloop.locale`, `paperloop.theme`), never in workspace data.

## Dependencies (verified on npm, 2026-11-28)

| Package | Version | License | Use |
| --- | --- | --- | --- |
| dexie | 4.4.7 | Apache-2.0 | IndexedDB wrapper |
| dexie-react-hooks | 4.4.0 | Apache-2.0 | `useLiveQuery` |
| react-router | 8.5.3 | MIT | URLs for each workspace and revision, back button |
| lucide-react | 1.81.0 | ISC | icons (1.82.0 was under 24 h old, which the minimumReleaseAge policy blocks) |
| fast-check | 4.11.0 | MIT | property tests (dev) |
| fake-indexeddb | 6.2.8 | Apache-2.0 | persistence tests in Node (dev) |

Tests keep using `node --test` with type stripping. No new test runner is added.

## Invariants (property tests, fixed seeds)

| # | Invariant |
| --- | --- |
| P1 | Quantities never become negative, whatever the operation sequence |
| P2 | A successful adjustment changes the quantity by exactly the delta. Additions then matching removals return the original quantity |
| P3 | A rejected operation returns the identical, unmodified input state |
| P4 | Committing new revisions never changes earlier snapshots (deep-frozen and compared) |
| P5 | The same inputs and ID sequence produce deeply equal outputs |
| P6 | Operations on workspace A never change workspace B (persistence) |
| P7 | A write with a stale expected revision is rejected and changes nothing (persistence) |
| P8 | A failed transaction, injected after the revision write, leaves the history and the pointer unchanged (persistence) |
| P9 | Export, then import as a copy, then export again yields the same states and operations |

## UI

Routes: `/workspaces`, `/w/:id` (overview), `/w/:id/inventory`, `/w/:id/history`, `/w/:id/history/:revisionId`, `/w/:id/documents`, `/w/:id/scanner`, `/w/:id/conflicts` (the last three are Planned pages), `/w/:id/more` (mobile), `/settings`.

Dialogs use the native `<dialog>` with `showModal()`, which gives a focus trap and Escape handling. Notifications go to an `aria-live` region. Plain CSS uses `--pl-*` tokens.
