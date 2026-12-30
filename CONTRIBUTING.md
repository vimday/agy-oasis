# Contributing to Oasis (`agy-oasis`)

Thank you for helping craft a calm, fast, high-craft workspace for Antigravity Desktop and `agy` CLI!

## Prerequisites

- **Node.js `>= 22.14.0`** (uses built-in `node:sqlite`, `node:test`, and native ESM)
- **macOS 13+** with Xcode Command Line Tools *(optional — required only for building the native macOS Swift audio/desktop-pet companion)*
- **C11 compiler** (`clang` / `gcc`) *(optional — required only for building the native C11 hook probe; Node fallback works automatically)*

## Local Development Workflow

```bash
npm ci
npm run build:native      # Compile native C11 hook + macOS Swift companion (use AGY_OASIS_SINGLE_ARCH=1 for fast local builds)
npm run build             # Build strict bundles into dist/plugin/ and dist/marketplace-themes/
npm run preview:studio    # Build offline interactive dist/studio-preview.html
npm run typecheck         # Full monorepo tsc --noEmit (strict, 0 any)
npm run check:hygiene     # Enforce LOC ceilings, bundle budgets, AGENTS.md cap, and 0 C heap symbols
npm test                  # Run the full automated test suite (including built-bundle VM smoke)
# Optional browser check after building. Set CHROME_BIN if Chrome is installed elsewhere.
AGY_OASIS_BROWSER_SMOKE=1 node --test tests/studio-browser-layout.test.mjs
npm run validate:dist     # Strictly validate dist/plugin via `agy plugin validate --strict`
```

## Non-Negotiable Engineering Gates

Every pull request must pass CI across macOS, Linux (`Node 22` & `22.14.0`), and Windows, and respect these hard architectural constraints:

| Gate | Requirement |
| :--- | :--- |
| **TypeScript File Size** | Every `.ts`/`.tsx` file under `packages/` **≤ 350 LOC** (extract clean helper modules instead of growing monolithic files). |
| **Swift / C File Size** | Every `.swift`/`.c` file under `native/` **≤ 1,200 LOC**; Swift compiles with `-warnings-as-errors`; C11 hook compiles with `-Wall -Wextra -Werror` and **0 heap allocation symbols**. |
| **Type Safety** | **0 `any`** across all workspaces; `npm run typecheck` exits 0. |
| **Browser Bundle Budgets** | `dist/plugin/dist/stage-ui.js ≤ 1,280 KB`, `dist/plugin/dist/studio-ui.js ≤ 960 KB`, zero `zod` / `eval` / `innerHTML` in browser bundles. |
| **Packer Safety** | Any module transformed by `scripts/browser-catalogs.mjs` must retain `assertPackedRefs` / export-parity checks and pass `tests/stage-bundle-smoke.test.mjs`. |
| **Plugin & Rule Caps** | `plugin/rules/AGENTS.md ≤ 2,048 bytes`; both `dist/plugin` and `dist/marketplace-themes` must pass `agy plugin validate --strict --json` with 0 findings. |
| **Version Sync** | Always bump versions via `node scripts/bump-version.mjs <X.Y.Z>` and verify with `node scripts/bump-version.mjs --check`. |
| **Host & User Privacy** | Never modify `~/.gemini/config/config.json`, `~/.gemini/oasis/config.json` (in automated scripts/tests), or Antigravity `app.asar`. |

## Pull Request Checklist

1. Add focused unit/regression tests under `tests/` covering every bug fix or new feature.
2. Update `README.md`, `README.zh-CN.md`, `plugin/skills/oasis-atelier/SKILL.md`, and `CHANGELOG.md` (EN + 简体中文) when changing user-facing behavior or CLI flags.
3. Confirm `npm run typecheck && npm run build && npm run check:hygiene && npm test` all pass locally before opening your PR.
