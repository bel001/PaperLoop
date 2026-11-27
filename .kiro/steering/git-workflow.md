---
inclusion: always
---

# Git Workflow

## Conventional Commits 1.0.0

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Scopes (use when they add meaning): `workspace`, `landing`, `web`, `brand`, `ui`, `core`, `merge`, `documents`, `scanner`, `vision`, `storage`, `offline`, `i18n`, `marketing`, `kiro`, `release`.

## Bilingual message format

One commit carries both languages. Never create separate commits per language.

```
type(scope): concise English description

EN:
- What actually changed.
- Important engineering decisions, when relevant.

ES:
- Qué cambió realmente.
- Decisiones técnicas importantes, cuando corresponda.

BREAKING CHANGE: <English description> / <descripción en español>
```

- Subject: English, imperative mood, lowercase after the colon, no trailing period, at most 72 characters.
- EN and ES bodies carry equivalent information, not one summarizing the other.
- Include the `BREAKING CHANGE:` footer only when applicable.
- Forbidden subjects: "update files", "changes", "final version", "fix stuff", and similar.
- On Windows, write the message to a temporary file outside the repository and use `git commit -F <file>` so multi-line UTF-8 text (á, é, ñ) is preserved.

## Workflow rules

- Small, atomic commits, one logical change each. Do not mix unrelated features.
- Before proposing a commit: review `git diff --staged`, run the relevant validation commands, and run the secret and private-path scans.
- After each meaningful task, present: proposed message, affected files, and actual validation results.
- **Wait for explicit owner approval before any `git commit` or `git push`.**
- Never commit secrets, credentials, caches, build output, private machine paths, or temporary files.
- Always keep `.kiro/steering/`, `.kiro/specs/`, and `.kiro/hooks/` under version control.
- Never fabricate commits, timestamps, authors, or co-authors. Never rewrite existing history (no amend of pushed commits, rebase, reset, or force-push).
- No nested Git repositories or submodules.
- In this workspace, run Git as `git -c safe.directory=<repo path> ...` after confirming the `origin` URL and root commit (see the project-foundation design).
