# ADR-0002: Run pnpm 12.23.0 through Corepack with a root script helper

- Status: Accepted
- Date: 2026-11-27
- Phase: 00

## Context

- The development machine has Node.js 24.20.0 and Corepack 0.35.0, but no global pnpm.
- The owner does not allow global installs, administrator privileges, or system-wide configuration changes. `corepack enable` writes shims next to the Node.js installation (`Program Files`), which can require administrator rights.
- `corepack pnpm <command>` works without enabling anything. Corepack downloads the version pinned in `packageManager` to the user cache.
- We verified that pnpm run through Corepack does **not** put a `pnpm` command on `PATH` for package scripts. A root script such as `"build": "pnpm -r build"` fails with "'pnpm' is not recognized".
- Writing `corepack pnpm` inside scripts would fail for contributors who use a standalone pnpm on Node.js 25 or newer, which no longer bundle Corepack.

## Decision

1. Pin `"packageManager": "pnpm@12.23.0"` in the root `package.json`. Use `corepack pnpm ...` in documentation.
2. Root scripts call `node scripts/pnpm.mjs <args>`. The helper re-invokes the pnpm executable that is already running, taken from `npm_execpath`, which pnpm sets for every script. It:
   - spawns the executable without a shell, passing arguments as an array (no quoting problems with spaces);
   - runs JavaScript entry points (`.js`, `.cjs`, `.mjs`) with the current Node.js binary;
   - inherits stdio and forwards the child's exit code;
   - sets `ASTRO_TELEMETRY_DISABLED=1` for the child process tree;
   - prints a clear error and exits with 1 when `npm_execpath` is missing or the executable cannot be started.

## Verification (Phase 00, Windows, PowerShell 5.1)

| Case | Result |
| --- | --- |
| Real Corepack pnpm (`pnpm-native.exe`) | `12.23.0`, exit 0 |
| JavaScript entry point located in a directory with spaces | Started via Node.js, exit 0 |
| Arguments `run "hello world" --flag=a b` | Received as `["run","hello world","--flag=a","b"]` |
| Child exits with 7 | Helper exits with 7 |
| Executable does not exist | `Failed to start ... ENOENT`, exit 1 |
| `npm_execpath` unset | Explanatory message, exit 1 |
| `ASTRO_TELEMETRY_DISABLED` in child | `1` |
| `corepack pnpm validate` with a type error | Exit 1 (`ERR_PNPM_RECURSIVE_RUN_FIRST_FAIL`) |

The "standalone pnpm" case was exercised with a stand-in JavaScript entry point, the same code path a JS-based pnpm install uses. A real standalone pnpm was not installed because global installs are not allowed.

## Consequences

- No global or administrator changes are needed. `corepack pnpm <script>` works on a clean Node.js 24 machine.
- Contributors with a standalone pnpm can drop the `corepack` prefix.
- Running Astro directly inside `apps/landing` (for example `corepack pnpm --filter @paperloop/landing run dev`) bypasses the helper, so telemetry is not disabled. The README tells contributors to use the root scripts or run `astro telemetry disable` once.
- Corepack is not bundled with Node.js 25 and newer. `.nvmrc` pins Node.js 24. On newer Node.js versions, install Corepack or pnpm separately at user level.
