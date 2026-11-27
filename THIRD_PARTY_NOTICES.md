# Third-party notices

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
| [@types/node](https://github.com/DefinitelyTyped/DefinitelyTyped) | 24.19.4 | MIT | `apps/web` (dev) | No |
| [pnpm](https://github.com/pnpm/pnpm) | 12.23.0 | MIT | package manager (via Corepack) | No |

## Transitive dependencies

`corepack pnpm licenses list -r` on 2026-11-27 reported 277 installed packages under these licenses: MIT (238), ISC (13), BSD-2-Clause (8), Apache-2.0 (5), BSD-3-Clause (4), BlueOak-1.0.0 (4), MPL-2.0 (2), Apache-2.0 AND LGPL-3.0-or-later (1), CC0-1.0 (1), 0BSD (1).

Licenses that carry specific obligations:

- **`@img/sharp-win32-x64`** (Apache-2.0 AND LGPL-3.0-or-later). This prebuilt binary for `sharp`, an optional Astro dependency, bundles libvips (LGPL-3.0-or-later). It runs only at build time on the developer's machine. PaperLoop does not distribute it, and it is not part of any built site. If a future phase distributes it, the LGPL notice and source-offer obligations apply.
- **`lightningcss`** (MPL-2.0). Build-time CSS tool used by Vite and Tailwind. It is not modified or distributed. If it were modified, the changed MPL-covered files would have to be published.
- **`typescript`, `sharp`, `aria-query`, `axobject-query`, `detect-libc`** (Apache-2.0). Development and build-time only. They are not distributed.

To regenerate the full list: `corepack pnpm licenses list -r`.

### Known prerelease in the dependency tree

`get-tsconfig@5.0.0-beta.6`, reached through `@paperloop/landing → astro@7.4.13 → get-tsconfig@5.0.0-beta.6`. Astro pins this exact version, so PaperLoop cannot choose another one. It runs only at build time to read `tsconfig.json` files, and it does not ship in the built site. The risk is limited to build-time bugs, which would appear as failing builds. It is MIT licensed.

## Future assets: attribution rules

- **Fonts** (Phase 01): Space Grotesk, Inter, and JetBrains Mono are licensed under the SIL Open Font License 1.1. Include each font's `OFL.txt` next to the self-hosted files, and list them here.
- **Icons**: Lucide is under the ISC license. List the version here when it is added.
- **Images and illustrations**: list the source, author, license, and any generation tool used for every asset that the project did not create from scratch. Generated images are never presented as real product screenshots.
- **New dependencies**: add a row to the table above in the same commit that adds the dependency.
