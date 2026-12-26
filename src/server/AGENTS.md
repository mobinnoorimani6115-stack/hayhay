# Server implementation rules

Scope: `src/server/` and its descendants. These rules supplement the root [AGENTS.md](../../AGENTS.md).

## Existing files

`db.ts` provides the lazy Prisma singleton. `mysql-config.ts` is a pure, unit-tested connection URL helper. Keep their existing roles and safe error messages; do not expose connection strings through errors.

Catalog and admin identity implement the following application/infrastructure layout; catalog also has pure domain mapping. Identity uses repository/crypto ports and database sessions. Shared errors, bounded JSON reading, Origin checks and HTTP response mapping exist. Checkout coordinates orders, catalog, inventory, identity, transfer instructions and audit in `workflows/checkout.ts`. Idempotency and shared opaque transaction capabilities exist. Receipt upload/download uses payments and `workflows/receipts.ts`; file I/O stays outside transactions. `workflows/receipt-approval.ts` authorizes ADMIN and atomically approves a pending receipt, consumes active stock reservations, marks the order PAID, writes audit and creates one private notification. Human review can finish after the original payment deadline because PAYMENT_UNDER_REVIEW holds its reservations; never release these with the expiry worker. Fulfillment remains future work:

```text
modules/<module>/
  index.ts                 public server use cases and queries
  domain/                  invariants, calculations and state transitions
  application/             orchestration, authorization, ports and transactions
  infrastructure/          Prisma repositories and external provider adapters
  contracts.ts             safe input/output contracts
shared/                    small shared transaction/error/clock abstractions
workflows/                 use cases coordinating several modules atomically
```

Create these files only as a concrete feature needs them. The module ownership table and transaction design are in [system-design.md](../../docs/system-design.md).

## Dependencies and boundaries

- Domain code does not import Prisma, React, Next.js or infrastructure. It accepts explicit inputs, including time when rules depend on it.
- Application code uses domain rules and repository/provider ports. Infrastructure implements those ports and may import the Prisma client internally.
- The public module entry point and adapters that access secrets or storage import `server-only`. Keep that side effect out of pure helpers shared with tests.
- A module may use another module's public API. It must not modify another module's owned tables directly. Cross-module transaction participants accept the same internal transaction context.
- Keep dependencies acyclic: transports and workers call workflows; workflows call public module APIs; modules never import workflows. `shared/` does not import business modules. Use a workflow to coordinate orders/payments/inventory instead of reciprocal module imports.
- `contracts.ts` exposes plain input/output types, not generated Prisma types or ORM entities. Any Prisma-specific transaction context remains internal to server application/infrastructure code.
- Do not return PrismaClient, transaction handles, ORM entities or repositories to UI code. Public DTOs expose only required fields and explicit money/time representations.
- Reuse the existing root database entry point. Do not hide extra `$transaction()` calls inside a repository participating in a use case transaction.

## Mutations

- Resolve the trusted actor on the server. Never accept `actorId`, role, authoritative price or review permission from a client payload.
- Validate transport input and business preconditions separately. Use resource-scoped reads/writes for ownership checks and state-conditional updates for concurrent commands.
- Use the common lock order from the system design: idempotency record when present, then Order, then Payment when present, then ProductVariant/Inventory pairs in sorted variant order, then Reservations. Workers and HTTP commands follow the same order; repositories must not acquire these locks in reverse.
- Perform status, reservation, amount, audit and idempotency changes atomically. A repository must not commit half of a workflow.
- Retry only known transient transaction conflicts with a fixed limit. External side effects are scheduled after commit through durable outbox data once implemented.
- Use semantic error codes at application boundaries; transport maps them to HTTP statuses. Do not return SQL errors, stack traces or secrets to users.

## Tests and definition of done

- Cover domain calculations and invalid state transitions with unit tests.
- Use actual MySQL transactions to prove constraints, rollback and competing updates for transactional features. Two independent connections are needed to test a race; two sequential calls are insufficient.
- Check authentication, ownership, repeated commands, expired reservations, provider failures and successful paths when the feature adds them.
- Keep test fixtures temporary. Do not insert real customer information or run destructive resets as a verification shortcut.
- A new real endpoint is complete only with authorization, validation, DTO/error mapping, relevant tests and updated documentation. A proposed endpoint in a document is not an implemented endpoint.
- Public catalog reads intentionally allow anonymous access and only return active public records. Protected use cases must resolve an authenticated actor before use. Run `check:architecture` when changing source imports; do not bypass it by moving an implementation into UI code or an external module name.
