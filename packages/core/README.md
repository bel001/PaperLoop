# @paperloop/core

The PaperLoop domain model in pure TypeScript. It has no DOM, React, storage, or translated text: functions return results and language-independent error codes, and the apps translate them.

| Module | Contents |
| --- | --- |
| `ids.ts` | Branded IDs (`ws_`, `itm_`, `rev_`, `op_`) and injectable ID generators |
| `quantity.ts` | `validateQuantity`, `parseQuantityInput`, `MAX_QUANTITY` (10^12) |
| `units.ts` | Unit codes and add/remove reason codes |
| `inventory.ts` | `Item`, `InventoryState`, the `Operation` union, and the pure `applyOperation` |
| `revision.ts` | Immutable `Revision` (operation plus full snapshot) |
| `summary.ts` | Dashboard figures. Totals are grouped per unit, never mixed |
| `exchange.ts` | Versioned export format, validation by replay, and remapping for "import as a copy" |
| `canonical.ts` | Canonical JSON and deep equality |
| `documents.ts` | Physical document checkouts, lifecycle, submission validation and normalization, idempotent intake, fingerprints |
| `merge.ts` | Three-way merge planning for a review batch, conflicts, decisions, resolution issues, the merge operation |
| `provenance.ts` | The `merge.applied` operation: sources, outcomes, effects, and their consistency checks for replay |

```sh
corepack pnpm --filter @paperloop/core test       # unit and property tests (fast-check, fixed seed)
corepack pnpm --filter @paperloop/core typecheck
```

The package is consumed as TypeScript source (`exports` points to `src/index.ts`). See [docs/architecture.md](../../docs/architecture.md) for the revision model.
