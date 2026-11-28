# Third-party notices

## Phase 07 release tooling and distribution

Owner-authorized development dependencies (registry metadata checked on 2026-11-28): `@playwright/test@1.65.1` (Apache-2.0; Node >=20), `@axe-core/playwright@4.14.1` (MPL-2.0; Node >=22.12.0), and `wrangler@4.169.0` (MIT OR Apache-2.0; Node >=22.12.0). None is included in the browser distributions. These are exact manifest pins; pnpm 12.23.0 and Node 24 remain in use. CI provisions exact Corepack 0.35.0 on its disposable runner with installation scripts disabled; no global tooling was installed on the owner's Windows system.

Wrangler brings build/deployment-only prereleases including `miniflare@5.20261127.0-beta` and `unenv@2.0.0-rc.24`. They are not application runtime. Its native helpers declare postinstall scripts: `esbuild@0.28.2` and `workerd@1.20261127.1` are explicitly **denied**, not enabled, in `allowBuilds`. The platform packages provide binaries without running these scripts; frozen install, CLI version checks and local Pages emulation work. No release-age exclusion or additional permitted script was added. Original audits remain available; the source tree is not declared vulnerability-free.

The registry still advertises `workbox-build@7.4.1` and `vite-plugin-pwa@2.0.0` as latest in this review; their supported ranges do not select the fixed `glob` major. The exact two moderate build-only exceptions recorded below are retained under the owner's Phase 07 authorization. `scripts/audit-policy.mjs` accepts only those exact IDs, versions, severity and reviewed build paths; production findings, changed versions/scopes, registry errors and new advisories fail independently. The instrumented browser/worker module check also excludes release-tool modules from the distributed runtime.

`scripts/distribution-licenses.mjs` inventories emitted browser modules and the worker, emits full `licenses.txt`/`licenses-sw.txt`, and includes the app MIT license, exact Dexie NOTICE and all three OFL texts. The discarded Astro prerender bundle is excluded; client modules are included. The published `qrcode-generator@2.0.4` has its copyright/MIT declaration in its module header rather than a standalone license file: the exact notice is preserved with the standard MIT permission/warranty text and its own copyright holder. The web build precaches license files and fails if required runtime texts/NOTICE are missing. The landing distribution has its own license output; commercial copy is unchanged. See [M0 evidence](docs/phase07-m0.md).

PaperLoop's own code is licensed under the [MIT License](LICENSE). It uses the third-party software listed below. These components remain the property of their respective authors and are distributed under their own licenses. PaperLoop claims no ownership of them.

## Direct dependencies (Phase 00)

| Package | Version | License | Used by | Ships in built output |
| --- | --- | --- | --- | --- |
| [astro](https://github.com/withastro/astro) | 7.4.13 | MIT | `apps/landing` | Build tool. Generated pages contain no Astro runtime in Phase 00 |
| [@astrojs/check](https://github.com/withastro/astro) | 0.9.12 | MIT | `apps/landing` (dev) | No |
| [tailwindcss](https://github.com/tailwindlabs/tailwindcss) | 4.3.5 | MIT | `apps/landing` (dev) | Generated CSS includes the Tailwind license banner |
| [@tailwindcss/vite](https://github.com/tailwindlabs/tailwindcss) | 4.3.5 | MIT | `apps/landing` (dev) | No |
| [react](https://github.com/facebook/react) | 19.3.1 | MIT | `apps/web` | Yes |
| [react-dom](https://github.com/facebook/react) | 19.3.1 | MIT | `apps/web` | Yes |
| [vite](https://github.com/vitejs/vite) | 8.4.0 | MIT | `apps/web` (dev) | No |
| [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react) | 6.3.0 | MIT | `apps/web` (dev) | No |
| [typescript](https://github.com/microsoft/TypeScript) | 6.0.3 | Apache-2.0 | both apps (dev) | No |
| [@types/react](https://github.com/DefinitelyTyped/DefinitelyTyped) | 19.3.3 | MIT | `apps/web` (dev) | No |
| [@types/react-dom](https://github.com/DefinitelyTyped/DefinitelyTyped) | 19.3.0 | MIT | `apps/web` (dev) | No |
| [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped) | 24.19.4 | MIT | `apps/web`, `apps/landing`, `packages/brand` (dev) | No |
| [pnpm](https://github.com/pnpm/pnpm) | 12.23.0 | MIT | package manager (via Corepack) | No |
| [sharp](https://github.com/lovell/sharp) | 0.35.5 | Apache-2.0 (libvips binary: LGPL-3.0-or-later) | `packages/brand` asset generator (dev) | No. Only its PNG output is committed |
| [opentype.js](https://github.com/opentypejs/opentype.js) | 2.0.0 | MIT | `packages/brand` asset generator (dev) | No |
| [@fontsource/space-grotesk](https://github.com/fontsource/font-files), [@fontsource/inter](https://github.com/fontsource/font-files), [@fontsource/jetbrains-mono](https://github.com/fontsource/font-files) | 5.3.0 | OFL-1.1 | `packages/brand` asset generator (dev): static weights used to outline text | No. The outlines appear in the logo artwork |

## Direct dependencies (Phase 03)

Versions and licenses verified on npm on 2026-11-28. None of them runs an install script.

| Package | Version | License | Used by | Ships in built output |
| --- | --- | --- | --- | --- |
| [dexie](https://github.com/dexie/Dexie.js) | 4.4.7 | Apache-2.0 | `apps/web` | Yes |
| [dexie-react-hooks](https://github.com/dexie/Dexie.js) | 4.4.0 | Apache-2.0 | `apps/web` | Yes |
| [react-router](https://github.com/remix-run/react-router) | 8.5.3 | MIT | `apps/web` | Yes |
| [lucide-react](https://github.com/lucide-icons/lucide) | 1.81.0 | ISC | `apps/web` | Yes, only the icons that are imported |
| [fast-check](https://github.com/dubzzz/fast-check) | 4.11.0 | MIT | `packages/core`, `apps/web` (dev) | No |
| [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) | 6.2.8 | Apache-2.0 | `apps/web` (dev) | No |

New transitive packages: `cookie-es` 3.1.1 (MIT) and `@remix-run/route-pattern` 0.22.1 (MIT) through `react-router`, and `pure-rand` 8.4.2 (MIT) through `fast-check`.

The Apache-2.0 packages that ship (`dexie`, `dexie-react-hooks`) are unmodified. `dexie-react-hooks` has no `NOTICE` file. Apache-2.0 section 4(d) requires redistributions to include the contents of `dexie`'s `NOTICE` file, which are:

> Dexie.js
> Copyright (c) 2014-2017 David Fahlander
> Licensed under the Apache License, Version 2.0.

**Mandatory before any deployment of `apps/web`:** the built output must also carry these notices, for example as a `licenses.txt` file next to `index.html`. This is tracked as a blocking requirement in [docs/deployment.md](docs/deployment.md).

## Direct dependencies (Phase 05)

Versions and licenses verified on npm on 2026-12-05. None of them runs an install script. The PDF and scanner code is loaded only when a user downloads a PDF or opens the scanner.

| Package | Version | License | Used by | Ships in built output |
| --- | --- | --- | --- | --- |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | 1.17.1 | MIT | `packages/documents` (PDF rendering) | Yes, in the lazily loaded PDF chunk |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) | 2.0.4 | MIT | `packages/documents` (QR module matrix) | Yes, in the lazily loaded PDF chunk |
| [jsqr](https://github.com/cozmo/jsQR) | 1.4.0 | Apache-2.0 | `packages/vision` (QR decoding) | Yes, in the lazily loaded scanner chunk |
| [pdfjs-dist](https://github.com/mozilla/pdf.js) | 6.5.438 | Apache-2.0 | `apps/web` (dev): renders generated PDFs to images in the browser acceptance walkthrough | No |
| [fast-check](https://github.com/dubzzz/fast-check) | 4.11.0 | MIT | `packages/documents`, `packages/vision` (dev) | No |

New transitive packages: `@pdf-lib/standard-fonts` 1.0.0 (MIT), `@pdf-lib/upng` 1.0.1 (MIT), `pako` 1.0.11 (MIT AND Zlib), and `tslib` 1.14.1 (0BSD) through `pdf-lib`, all shipped in the PDF chunk; `@napi-rs/canvas` 1.2.1 (MIT) and its platform binary packages, an optional dependency of `pdfjs-dist`, dev only.

`jsqr` is Apache-2.0, unmodified, and has no `NOTICE` file. Its license text must be included with deployments, together with the other notices required before deployment (see [docs/deployment.md](docs/deployment.md)). The PDF uses only the 14 standard PDF fonts (Helvetica, Courier), which are referenced by name and not embedded.

## Direct dependencies (Phase 06)

Versions and licenses verified on npm on 2026-11-28. None of them runs an install script (0 packages with `requiresBuild` in the lockfile after the change).

| Package | Version | License | Used by | Ships in built output |
| --- | --- | --- | --- | --- |
| [workbox-window](https://github.com/GoogleChrome/workbox) | 7.4.1 | MIT | `apps/web`: registers the offline worker and reports its state | Yes, a small chunk of the app bundle (about 5.5 KiB) |
| [vite-plugin-pwa](https://github.com/vite-pwa/vite-plugin-pwa) | 2.0.0 | MIT | `apps/web` (dev): web app manifest, worker build (`injectManifest`), registration helper | Only its registration helper, bundled with `workbox-window` |
| [workbox-build](https://github.com/GoogleChrome/workbox) | 7.4.1 | MIT | `apps/web` (dev): builds `sw.js` and its precache list | No |
| [workbox-core](https://github.com/GoogleChrome/workbox), [workbox-precaching](https://github.com/GoogleChrome/workbox), [workbox-routing](https://github.com/GoogleChrome/workbox) | 7.4.1 | MIT | `apps/web` (dev): imported by `src/sw.ts` | Yes, bundled into `sw.js` (about 18.6 KiB) |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) | 1.2.1 | MIT | `apps/web` (dev): renders synthetic test photos in Node for the offline acceptance | No |

`@napi-rs/canvas` was already in the lockfile as an optional dependency of `pdfjs-dist` (Phase 05); Phase 06 only makes it a direct development dependency.

The build-time tree of `vite-plugin-pwa` and `workbox-build` added about 329 lockfile entries (443 → 772), mostly Babel, Rollup, Terser, Ajv, and `glob`. None of them ships in the app. Licenses of the 305 installed new packages: MIT 272, ISC 12, BlueOak-1.0.0 7, Apache-2.0 5, BSD-2-Clause 4, BSD-3-Clause 3, CC-BY-4.0 1 (`caniuse-lite`, browser support data), MIT OR CC0-1.0 1. The remaining 24 entries are Rollup platform binaries for other operating systems, not installed on the verification machine; they are published under MIT with Rollup.

`rollup` is pinned with `overrides: { 'workbox-build>rollup': 4.68.8 }` in `pnpm-workspace.yaml`. The newest version, 4.68.9, was published less than 24 hours before installation, so its platform binaries failed the repository's `minimumReleaseAge` rule. 4.68.8 is older than seven days. The age rule and the build-script policy are unchanged, and there is no `minimumReleaseAgeExclude` entry.

Security audit repeated on 2026-11-28: `corepack pnpm audit --prod --json` exits 0 with no known advisories; `corepack pnpm audit --dev --json` exits 1 with the two moderate advisories below. The complete dependency tree is **not vulnerability-free**.

| Installed dependency | Exact advisory identifiers | Affected / patched versions (audit response) | Scope and risk |
| --- | --- | --- | --- |
| `glob@11.1.0` | npm `1244013`; [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4); CWE-400 | `>=9.0.0 <=14.0.1` / `>=14.0.2` | Build-time filesystem traversal can continue after AbortSignal cancellation, consuming resources |
| `minimatch@10.2.6` | npm `1244623`; [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249); CWE-405 | `>=7.0.0 <11.0.1` / `>=11.0.1` | Build-time denial of service through globparts amplification |

Both are reached through `apps/web -> workbox-build -> glob -> minimatch` (and through `vite-plugin-pwa -> workbox-build`). They operate on the build output with fixed repository-controlled patterns, rather than browser input. A production dependency audit alone does not prove bundle membership: the Phase 06 release check additionally inspected application and service-worker source maps, confirming that `glob`, `minimatch`, and `workbox-build` are absent while the Workbox runtime modules are present. Reproduce with `node apps/web/acceptance/check-browser-bundle.mjs` once the acceptance tooling commit is included. Build resource-exhaustion risk remains; the deployed runtime has no exposure to these two packages in this checked build.

The owner explicitly declined additional `glob` or `minimatch` overrides. [Workbox #3599](https://github.com/GoogleChrome/workbox/issues/3599) records the unsupported fixed-major dependency ranges; [Workbox #3594](https://github.com/GoogleChrome/workbox/issues/3594) reports an empty Linux precache after forcing an incompatible `minimatch` major under `glob` 11. Preserve the lockfile and the sole authorized Rollup 4.68.8 override, `allowBuilds: {}`, and the default `strictDepBuilds` and `minimumReleaseAge` policies.

Pending: review compatible Workbox / PWA-plugin releases against these exact advisory IDs, without bypassing pnpm security policies. Phase 07 must run a frozen install, production build, precache completeness check, and its fault tests on Linux CI before deployment or any dependency-policy reconsideration. No Linux CI result is claimed in Phase 06.

## Fonts (Phase 01, bundled in both apps)

The font files are included in `packages/brand/fonts/` and shipped in both apps' built output. Each family is licensed under the **SIL Open Font License 1.1**. The license text, with the copyright notice, is distributed next to the files, as the OFL requires. None of the families declares a Reserved Font Name. The files are unmodified Latin-subset variable WOFF2 builds of the Google Fonts versions, obtained from Fontsource 5.3.0 (`@fontsource-variable/*`, OFL-1.1). The license texts are copied from `github.com/google/fonts`.

| Family | File | Copyright | License file |
| --- | --- | --- | --- |
| Space Grotesk | `space-grotesk-latin-wght-normal.woff2` | Copyright 2020 The Space Grotesk Project Authors (https://github.com/floriankarsten/space-grotesk) | `packages/brand/fonts/space-grotesk-OFL.txt` |
| Inter | `inter-latin-wght-normal.woff2` | Copyright 2020 The Inter Project Authors (https://github.com/rsms/inter) | `packages/brand/fonts/inter-OFL.txt` |
| JetBrains Mono | `jetbrains-mono-latin-wght-normal.woff2` | Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono) | `packages/brand/fonts/jetbrains-mono-OFL.txt` |

Obligations: the fonts may not be sold by themselves, and any redistribution must keep the copyright notice and the license.

## Transitive dependencies

`corepack pnpm licenses list -r` on 2026-11-28 reported 303 installed package versions under these licenses: MIT (255), ISC (15), Apache-2.0 (8), BSD-2-Clause (8), BlueOak-1.0.0 (4), BSD-3-Clause (4), OFL-1.1 (3), MPL-2.0 (2), CC0-1.0 (2), Apache-2.0 AND LGPL-3.0-or-later (1), 0BSD (1).

Licenses that carry specific obligations:

- **`@img/sharp-win32-x64`** (Apache-2.0 AND LGPL-3.0-or-later). This prebuilt binary for `sharp`, an optional Astro dependency, bundles libvips (LGPL-3.0-or-later). It runs only at build time on the developer's machine. PaperLoop does not distribute it, and it is not part of any built site. If a future phase distributes it, the LGPL notice and source-offer obligations apply.
- **`lightningcss`** (MPL-2.0). Build-time CSS tool used by Vite and Tailwind. It is not modified or distributed. If it were modified, the changed MPL-covered files would have to be published.
- **`typescript`, `sharp`, `aria-query`, `axobject-query`, `detect-libc`, `fake-indexeddb`** (Apache-2.0). Development and build-time only. They are not distributed.
- **`dexie`, `dexie-react-hooks`** (Apache-2.0). Shipped unmodified in the `apps/web` bundle (see Phase 03 above).

To regenerate the full list: `corepack pnpm licenses list -r`.

### Known prerelease in the dependency tree

`get-tsconfig@5.0.0-beta.6`, reached through `@paperloop/landing → astro@7.4.13 → get-tsconfig@5.0.0-beta.6`. Astro pins this exact version, so PaperLoop cannot choose another one. It runs only at build time to read `tsconfig.json` files, and it does not ship in the built site. The risk is limited to build-time bugs, which would appear as failing builds. It is MIT licensed.

Phase 06 adds build-time prereleases in the `apps/web` tree, none of which ships in the app:

- `@trickfilm400/rollup-plugin-off-main-thread@3.0.0-pre1` (MIT), required by `workbox-build@7.4.1`, which pins it. `vite-plugin-pwa` runs it while bundling `sw.js`.
- `gensync@1.0.0-beta.2` (MIT), required by `@babel/core`, used by `workbox-build`.
- `@babel/plugin-proposal-private-property-in-object@7.21.0-placeholder-for-preset-env.2` and `@babel/preset-modules@0.1.6-no-external-plugins` (MIT). These are version labels that Babel publishes on purpose, used by `@babel/preset-env`.

## Future assets: attribution rules

- **Fonts**: list any new font file in the table above, with its license file next to it.
- **Logo and brand artwork**: the Paper Branch logo, icons, social images, and illustrations are original work created for PaperLoop and licensed under the project's MIT License. The wordmark and the text in the images are Space Grotesk, Inter, and JetBrains Mono glyphs converted to outlines. The OFL permits this, because the license does not apply to documents and artwork created with the fonts. "PaperLoop" is a working name and has not been cleared as a trademark.
- **Icons**: `apps/web` uses Lucide icons through `lucide-react` 1.81.0 (ISC), listed in the Phase 03 table.
- **Images and illustrations**: list the source, author, license, and any generation tool used for every asset that the project did not create from scratch. Generated images are never presented as real product screenshots.
- **New dependencies**: add a row to the table above in the same commit that adds the dependency.
