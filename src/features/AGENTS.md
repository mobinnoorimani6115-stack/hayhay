# Frontend feature modules

Scope: `src/features/` and its descendants. Follow the root [AGENTS.md](../../AGENTS.md).

- Each existing capability owns its screens, UI, pure model and explicit demo fixtures. Create folders only when they have real code.
- Import another feature through its declared public entries: `index.ts` for pure data/types/rules, `client.ts` for interactive components, `server.ts` for server screens, and `ui.ts` for universal presentation. Narrow public `client/<entry>.ts` and `server/<entry>.ts` entries are also allowed (one level only) to avoid loading unrelated client dependencies. Not every feature needs every entry.
- Avoid a shared client entry that exports both a ubiquitous provider and a route-specific screen. The cart page uses `cart/client/page`; admin login uses `auth/server/admin`, and product details use `catalog/server/product`.
- Keep `index.ts` framework-free. Do not re-export client components, server screens or browser adapters from it. Keep `server.ts` behind `server-only` and mark `client.ts` with `use client`.
- Files within a feature may use relative imports to its internals. Cross-feature imports must use the public entries; `check:architecture` enforces this, including type imports.
- `model/` has pure rules and selectors; it does not depend on React, Next.js, browser storage or infrastructure. `infrastructure/` adapts browser I/O. `ui/` and `screens/` compose them.
- Keep route params, metadata, static generation, redirects and authentication in `src/app/` adapters or the server authorization layer. Features never import route files.
- Keep generic components in `src/components/` and pure generic helpers in `src/lib/`. Those folders cannot import features, routes or backend runtime.
- Backend use cases and persistence belong to `src/server/modules/`. Feature fixtures are demo data and never replace a failed database operation.
- Every admin route must call server authorization before rendering its screen. Demo screens are not authorized database queries; future real reads/mutations must also authorize in their backend use case.
- Preserve the cart storage key and data format during refactors. The cart provider belongs to the storefront shell, not the global root layout or admin shell.
- Run architecture checks, unit tests, TypeScript and build after moving imports. Run browser tests for route, provider or screen changes. Keep MySQL running.
