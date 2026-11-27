# ADR-0001: Use TypeScript 6.0.3 instead of TypeScript 7

- Status: Accepted
- Date: 2026-11-27
- Phase: 00

## Context

On 2026-11-27 the npm `latest` tag of `typescript` was 7.0.2. The landing app type-checks `.astro` files with `@astrojs/check@0.9.12`, which declares the peer dependency `typescript: ^5.0.0 || ^6.0.0`. Installing TypeScript 7 would violate that peer range. We do not override peer checks.

## Decision

Use TypeScript **6.0.3**, the newest 6.x release, for the whole workspace. The version is defined once in the pnpm catalog (`pnpm-workspace.yaml`) and referenced as `catalog:` by `apps/landing` and `apps/web`.

## Consequences

- `astro check` and `tsc` run with a supported TypeScript version. Phase 00 verification: 0 errors in both apps.
- `@types/react` 19.3.3 and `@types/react-dom` 19.3.0 are published under the `ts6.0` tag, so typings are compatible.
- All configs set `types` explicitly and avoid options deprecated in TypeScript 6 (`baseUrl`, `moduleResolution: node10`, ES5 targets).
- We miss TypeScript 7 improvements, mainly faster type checking, until we upgrade.

## Revisit when

`@astrojs/check` (or its successor) declares support for TypeScript 7. Then change the catalog entry, run `corepack pnpm validate`, and supersede this ADR.
