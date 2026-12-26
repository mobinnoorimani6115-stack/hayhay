<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Project instructions

These instructions apply to the whole repository. Read a more specific `AGENTS.md` when working inside its directory. Preserve the generated Next.js block above.

## Current state and sources of truth

- This is Nay Polika, a Persian RTL storefront built with Next.js App Router, TypeScript, React, Tailwind and Prisma/MySQL.
- Catalog and dashboard/product screens use fixtures; the browser cart uses localStorage. Customer login/registration and admin login use MySQL sessions. Checkout, reservations, private admin orders, shipping quotes, card transfer, private receipts and admin receipt approval to PAID are implemented. Approval atomically consumes stock and creates a private customer notification; fulfillment is future work. See [receipts](docs/receipts.md) and [checkout](docs/checkout.md).
- The catalog backend is implemented at `src/server/modules/catalog/` with public read-only `/api/products` and `/api/products/[slug]` endpoints backed by MySQL. UI fixtures remain an explicit, separate path; see [API contracts](docs/api.md).
- MySQL is configured and all five migrations are applied locally. The fifth adds private notifications and a functional unique index allowing only one approved payment per order. The current local installation is 8.0.31; Docker declares 8.4. Database availability does not mean the UI reads from it.
- User preference: keep local MySQL running. Do not stop it as cleanup after tests or reviews; stop only when the user explicitly requests it. The current Windows user has the `NayPolika MySQL` scheduled task for automatic startup at sign-in.
- Admin authentication and trusted local provisioning are documented in [admin-auth](docs/admin-auth.md). Never copy the owner's phone/password or the private credential file into source, tests or docs.
- Customer registration opens the private `/account` page. Identity owns the authorized profile query; it exposes only full name, mobile and ISO registration date. Preserve the checkout continuation link and customer/admin role separation. See [checkout](docs/checkout.md).
- Owner preference: visible demo/test/sample banners and copy were removed from storefront, checkout and admin UI. Preserve this wording preference; internal fixtures, cart storage keys and `isTest` provenance remain unchanged. Removing copy does not make fixture screens database-backed.
- Read [README](README.md) for execution, [architecture](docs/architecture.md) for current behavior, [system design](docs/system-design.md) for the target backend, and [review](docs/backend-review.md) for known gaps.
- Check `package.json`, source and migrations before trusting version numbers or implementation claims in documentation. Mark proposed APIs, modules and infrastructure as proposed until they exist.

## Implementation boundaries

- Evolve the backend as a modular monolith in this repository. Keep business modules under `src/server/modules/<module>/`; catalog, identity, orders, inventory, transfer instructions and order audit are implemented; checkout coordinates them in `src/server/workflows/`. Create other modules only alongside a concrete use case.
- Frontend features use public `index.ts` (pure data/types), `client.ts` (interactive UI), `server.ts` (server-only screens) and `ui.ts` (universal presentation) where needed; narrow one-level `client/<entry>.ts` and `server/<entry>.ts` public entries keep route bundles separate. Cross-feature imports must use these entries; see [project structure](docs/project-structure.md) and [frontend rules](src/features/AGENTS.md).
- `src/components/` and `src/lib/` are independent shared primitives and cannot depend on features, app routes or backend runtime. The cart provider belongs to the storefront shell.
- `src/features/` currently owns UI behavior and fixtures. Do not place database clients, session secrets or provider credentials there.
- Keep Next.js pages, Route Handlers and Server Actions thin: parse transport input, invoke a use case and map its result to a safe DTO or response.
- Server Components call authorized query/use-case functions directly; do not add HTTP calls to the application's own API just to read the same data.
- A module exposes a small public entry point. Cross-module callers use that public interface, not internal repositories or generated Prisma records.
- Keep module dependencies acyclic. Put workflows spanning orders, inventory and payments in the target `src/server/workflows/` layer; modules do not import workflows, and shared primitives do not import business modules. Do not create that folder until a concrete workflow is implemented.
- Domain rules are pure TypeScript. Keep Next.js, Prisma, cookies and external I/O out of domain code. Persistence and providers belong in infrastructure adapters.
- Create only layers needed for the requested use case. Do not generate empty modules, generic CRUD frameworks or microservices as placeholders.
- A use case owns the transaction. Repositories participating in it must use the supplied transaction context. Reuse `getDb()`; do not create a PrismaClient per request or repository.
- Performance work must measure production builds, preserve authorization, avoid cross-user/session caches, and keep comparisons reproducible; see [performance](docs/performance.md).
- Keep the current demo usable while implementing a real path. Do not silently substitute fixtures when a real database operation fails.

## Data and correctness

- MySQL is the active provider. The PostgreSQL SQL under `prisma/postgresql-migrations/` is historical and must not be deployed to MySQL.
- Preserve applied migrations. Add a new migration for schema changes, including SQL CHECK constraints or functional indexes absent from Prisma's schema representation.
- Use `db:migrate` to apply committed migrations. `db:dev` additionally requires a separately configured shadow database; the current account is scoped to the primary database.
- UUIDs are `CHAR(36)`, dates use UTC `DATETIME(3)`, money is integer toman in BigInt, dimensions are Decimal, and product images are JSON arrays of strings.
- Convert money/Decimal/date values explicitly in DTOs. Never serialize private Prisma rows wholesale or silently convert BigInt beyond JavaScript's safe integer range.
- Enforce minimum pipe quantity 10 and minimum fitting/accessory quantity 1 on the server before real order creation. Recalculate prices and stock from server records.
- Stock reservation/consumption/release and order/payment transitions require one atomic transaction, consistent lock ordering, state preconditions and bounded conflict retries. Keep SMS/file/network operations outside the transaction.
- Persist idempotency for repeatable order/payment commands before enabling them. Add worker/outbox storage through explicit migrations when those features are implemented; idempotency now exists for order commands; outbox does not.
- Never log or commit `.env`, tokens, passwords, OTPs, receipt contents or connection URLs containing credentials.

## Access control and external effects

- Authenticate and authorize every real mutation in its use case. Check ownership as well as role; a URL, UI control or proxy check alone is insufficient.
- Do not expose real customer/order/payment data through demo admin fixtures. Admin pages now require a server-verified ADMIN session; preserve authorization in every real query and mutation when replacing fixtures.
- Keep server entry points and persistence/provider modules behind `server-only`. Pure validation/domain helpers may remain importable by unit tests without server runtime dependencies.
- Use parameterized queries. Never interpolate request data into SQL identifiers or raw SQL strings.
- Scope idempotency keys, private downloads and cache entries to the authenticated actor and operation. Do not share private data through public caches.
- Authenticate again on every request, including idempotent replays; replaying a saved result must not bypass current resource authorization.
- Preserve unrelated working-tree changes. This repository already has work in progress; inspect `git status` and the relevant diff before editing.

## Verification and reporting

- Use `npm.cmd` in Windows PowerShell. Choose checks for the change: unit tests for rules, `test:db` for database behavior, e2e for UI flows; use `typecheck`/build for relevant application changes.
- Run `npm.cmd run check:architecture` for source changes. It enforces public backend/frontend entry points, layer direction, independent shared code, client/server separation and runtime acyclicity; it also follows indirect imports from domain/contracts. Add regression cases when extending those rules.
- Database integration tests require MySQL and `.env`. Most fixtures roll back; checkout tests commit temporary rows then clean only those fixtures. Auto-increment counters can still advance. The migration test discovers committed migration directories and compares their names to applied history.
- For documentation-only edits, check formatting, links, script names and factual claims; do not rerun unrelated builds or claim unexecuted checks passed.
- Record actual verification and unresolved limitations in the handoff. A schema, a design document or a mocked test is not evidence of an implemented production feature.
- Update the relevant README/design/operations document when behavior, environment variables, module boundaries or migrations change.
