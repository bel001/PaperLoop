# Optional development tooling

The table below records optional tools individually. Phase 07 additionally authorizes pinned local release tools: `@playwright/test@1.65.1` (Apache-2.0), `@axe-core/playwright@4.14.1` (MPL-2.0) and `wrangler@4.169.0` (MIT OR Apache-2.0). They are development dependencies, not application runtime. No additional dependency build script is enabled. See [M0 evidence](phase07-m0.md). The shipped apps make no requests to external design or AI services.

| Tool | Status | Intended use | Notes |
| --- | --- | --- | --- |
| Context7 (MCP) | Not installed | Up-to-date library documentation while coding | Development only |
| Playwright MCP (`@playwright/mcp`, Microsoft, Apache-2.0) | **Configured at user level** (Phase 01, owner-approved) | Browser inspection and visual review of the brand board | Development only. Not a project dependency, and not in any `package.json` or the lockfile. It runs through `npx` from `~/.kiro/settings/mcp.json`. Its output folder `.playwright-mcp/` is gitignored. Playwright test runner decision in Phase 07 |
| Figma | Not installed | Design exploration for brand and UI | Exports must be committed as original assets with their source noted |
| Google Stitch | Not installed | UI exploration | Output is a reference only, never copied into the product unreviewed |
| External image-generation tools | Not used | Promotional imagery in `marketing/` | Check the tool's license terms. Record the tool and prompt source in `THIRD_PARTY_NOTICES.md`. Never shown as real product screenshots |
| Lucide | Not installed | Standard interface icons in `apps/web` | ISC license. Bundle the icons locally, never from a CDN |
| Original SVG assets | Not created | Logo, technical illustrations | Created in Phase 01, owned by the project |

## MCP configuration

If MCP servers are approved later, keep their configuration at the user level (`~/.kiro/settings/mcp.json`) and keep credentials in environment variables. The workspace file `.kiro/settings/mcp.json` is ignored by Git because it can contain credentials.
