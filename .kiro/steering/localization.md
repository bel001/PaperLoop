---
inclusion: always
---

# Localization (en / es)

PaperLoop ships in **English (`en`, default)** and **Spanish (`es`)**. Spanish is a fully supported language with equivalent functionality and UX, never a partial translation.

## Language rules by artifact

| Artifact | Language |
| --- | --- |
| UI text, landing content, printable document labels, user docs (`docs/en`, `docs/es`), marketing | English and Spanish |
| `README.md` / `README.es.md` | English / Spanish, kept in sync, with visible language links |
| Commit messages | English subject + EN and ES bodies (see `git-workflow.md`) |
| Source code, comments, identifiers, specs, ADRs, architecture docs | English only |
| Devpost submission and hackathon presentation | English |
| Product name | Always "PaperLoop", never translated |

## Implementation rules (from the phase that builds each surface)

- No hardcoded user-facing strings in components. Use semantic keys (`inventory.item.quantityLabel`), grouped by feature, in separate locale files per language.
- Every key exists in both locales. Missing keys fail type checking or tests.
- Translation resources are bundled locally. No runtime translation APIs. Both languages work offline.
- Use `Intl` (`DateTimeFormat`, `NumberFormat`, `PluralRules`, `RelativeTimeFormat`) for dates, numbers, and plurals.
- Keep language-independent: domain logic, event types, storage schemas, document IDs, QR payloads, field identifiers, and merge rules.
- Printed documents: human-readable labels follow the selected language. Machine-readable parts (QR payload, field anchors, IDs) are identical in both languages so scanning and merging never depend on display language.
- Language preference is stored locally. Changing language never modifies workspaces, revisions, or documents.
- Accessibility labels (`aria-label`, `alt`) are translated too. Set `lang` on `<html>`.
- Design for Spanish text roughly 20–30% longer than English. Avoid fixed-width text containers.
- Landing: English at `/`, Spanish at `/es/`, using Astro's native i18n routing. Localized SEO, Open Graph, `hreflang`, and canonical URLs. Accessible EN/ES switcher that keeps the current page.
- Do not install localization libraries before the phase that needs them (landing: Phase 02, app: Phase 03).

## Glossary (use consistently)

| English | Español |
| --- | --- |
| Workspace | Espacio de trabajo |
| Revision | Revisión |
| Branch | Rama |
| Merge | Conciliación |
| Merge conflict | Conflicto de conciliación |
| Audit history | Historial de auditoría |
| Scan document | Escanear documento |
| Document | Documento |
| Inventory | Inventario |
| Item | Artículo |
| Quantity | Cantidad |
| Change | Cambio |
| Provenance | Procedencia |
| Conflict resolution | Resolución de conflictos |
| Printable document | Documento imprimible |
| Settings | Configuración |
| Docs (bottom-navigation label for Documents only) | Docs |
| Offline use | Uso sin conexión |
| Update (new app version) | Actualización |
| Reload | Recargar |
| Timeline (of a document) | Cronología |

Add new terms here before using them in the UI.
