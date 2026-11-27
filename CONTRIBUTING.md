# Contributing to PaperLoop

Thanks for your interest. Setup instructions are in the [README](README.md) ([Español](README.es.md)).

## Before you open a pull request

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm validate
```

`validate` must exit with code 0. Do not commit secrets, `.env` files, build output, or machine-specific paths.

## Language rules

- Code, comments, identifiers, specs, ADRs, and technical docs: English.
- User-facing text and user docs: English and Spanish, kept equivalent. See [`.kiro/steering/localization.md`](.kiro/steering/localization.md).
- The product name "PaperLoop" is never translated.

## Commit messages

We follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Every commit has an English subject and equivalent English and Spanish bodies. Full rules: [`.kiro/steering/git-workflow.md`](.kiro/steering/git-workflow.md).

```
type(scope): concise English description

EN:
- What actually changed.

ES:
- Qué cambió realmente.
```

- Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scopes: `workspace`, `landing`, `web`, `brand`, `ui`, `core`, `merge`, `documents`, `scanner`, `vision`, `storage`, `offline`, `i18n`, `marketing`, `kiro`, `release`.
- Subject: imperative mood, at most 72 characters, no trailing period.
- One commit per logical change, with both languages in the same commit.
- To keep accented characters intact on Windows, write the message to a UTF-8 file outside the repository and run `git commit -F <file>`.

### Example: feature

```
feat(landing): scaffold minimal Astro placeholder app

EN:
- Add @paperloop/landing with Astro, Tailwind CSS, and @astrojs/check.
- Add a placeholder page with lang="en" that applies an Electric Ink
  color token to verify the Tailwind pipeline.

ES:
- Agrega @paperloop/landing con Astro, Tailwind CSS y @astrojs/check.
- Agrega una página provisional con lang="en" que aplica un color de
  Electric Ink para verificar el pipeline de Tailwind.
```

### Example: breaking change (illustrative)

```
refactor(core)!: rename revision id field to revisionId

EN:
- Rename Revision.id to Revision.revisionId to separate it from
  document IDs in QR payloads.

ES:
- Renombra Revision.id a Revision.revisionId para distinguirlo de los
  ID de documento en los payloads QR.

BREAKING CHANGE: Revision.id is now Revision.revisionId. / Revision.id
ahora es Revision.revisionId.
```

## License

By contributing, you agree that your contributions are licensed under the [MIT License](LICENSE).
