# Requirements: Core Inventory Workspace (Phase 03, Quick Spec)

Status: **Approved for implementation by the owner.** Scope: `packages/core` (new) and `apps/web`. No document generation, scanning, merge engine, service worker, auth, or sync.

## R1. Domain package (`packages/core`)
1. Pure TypeScript with no React, DOM, database, or translated text. Errors are language-independent codes.
2. Quantities SHALL be safe non-negative integers. Fractional, negative, infinite, NaN, and unsafe values SHALL be rejected with a code.
3. Every inventory change SHALL be an operation (domain event). Applying an operation is pure and deterministic. An invalid operation returns an error and leaves the input state unchanged.
4. Units are codes. Totals SHALL be grouped by unit and never summed across units.

## R2. Revisions
1. A workspace SHALL start with an immutable initial revision (sequence 0, no parent, empty inventory).
2. Each successful inventory operation SHALL create exactly one new revision, with a stable ID, the workspace ID, the parent revision ID, the sequence, the timestamp, the operation, and the resulting snapshot.
3. Stored revisions SHALL never be modified. Any past revision SHALL be inspectable without changing current state.
4. Future physical documents SHALL be able to reference a revision by ID, and that revision's snapshot SHALL not change.

## R3. Persistence (Dexie + IndexedDB)
1. Writing the new revision and moving the workspace's current-revision pointer SHALL happen in one `rw` transaction. The transaction reads and checks the expected current revision first.
2. IF the expected revision is not the current one (another tab wrote first), THEN the write SHALL fail with `revision.stale` and change nothing.
3. Any failure SHALL leave the inventory, the history, and the pointer unchanged.
4. Quota, open, and unknown storage failures SHALL map to error codes shown to the user.
5. Workspaces SHALL be isolated. An operation on one SHALL never change another.

## R4. Features
1. Workspaces: create, select, rename, archive, restore. Several can exist.
2. Items: create, edit, search, filter (status, unit, low stock), archive, restore.
3. Stock: add or remove with a reason code and an optional note.
4. Dashboard derived from stored data: active items, totals per unit, low stock, recent operations.
5. History: list of revisions with operation summaries, plus a read-only revision view.
6. Export as versioned JSON (`paperloop.workspace`, version 1). The import SHALL validate the structure, the revision chain, and a replay of every snapshot. It SHALL never replace an existing workspace. If the ID already exists, it offers "import as copy" with new IDs.
7. An optional example workspace with the 10-box scenario.
8. Settings: language (en/es), theme (system/light/dark), stored locally. Storage information and backup guidance. The UI SHALL NOT claim the data syncs across devices.
9. Documents, Scanner, and Conflicts appear in the navigation, labeled Planned, with no fake actions.

## R5. UI quality
1. Desktop has a sidebar. Mobile has a bottom navigation and touch targets of at least 44 px. No horizontal overflow from 360 to 1440 px.
2. Every visible string, validation message, empty state, accessibility label, and notification exists in English and Spanish, from typed local dictionaries. Changing the language does not touch data.
3. Electric Ink tokens are used through CSS custom properties (ADR-0003). The brand is unchanged.

## R6. Verification
1. Unit and fast-check property tests cover the invariants in `design.md` with fixed seeds.
2. Persistence integration tests run on fake-indexeddb, including two connections that simulate two tabs.
3. A Playwright walkthrough covers the 14 required steps, plus workspace isolation, two tabs, viewports, both languages and themes, the keyboard, and the console and network.
