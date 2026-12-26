import assert from "node:assert/strict";
import test from "node:test";
import {
  findCycles,
  findRuntimeLeaks,
  importViolations,
  type ImportEdge,
} from "../scripts/architecture-rules";

function edge(
  from: string,
  to: string,
  specifier = "./dependency",
  typeOnly = false,
): ImportEdge {
  return { from, to, specifier, typeOnly };
}

test("architecture rejects access to another module's implementation while allowing public contracts", () => {
  const from = "src/server/modules/orders/application/place.ts";
  assert.ok(
    importViolations(
      edge(from, "src/server/modules/catalog/infrastructure/repository.ts"),
    ).length,
  );
  assert.deepEqual(
    importViolations(edge(from, "src/server/modules/catalog/index.ts")),
    [],
  );
  assert.deepEqual(
    importViolations(
      edge(from, "src/server/modules/catalog/contracts.ts", "./types", true),
    ),
    [],
  );
});

test("architecture rejects inverted layers, framework-dependent domains and client/server leaks", () => {
  assert.ok(
    importViolations(
      edge("src/server/modules/catalog/domain/price.ts", "", "@prisma/client"),
    ).length,
  );
  assert.ok(
    importViolations(
      edge(
        "src/server/modules/catalog/domain/price.ts",
        "src/server/modules/catalog/application/use-case.ts",
      ),
    ).length,
  );
  assert.ok(
    importViolations(
      edge(
        "src/server/modules/catalog/index.ts",
        "src/server/workflows/order.ts",
      ),
    ).length,
  );
  assert.ok(
    importViolations(
      edge(
        "src/server/shared/errors.ts",
        "src/server/modules/catalog/index.ts",
      ),
    ).length,
  );
  assert.ok(
    importViolations(
      edge("src/components/client.tsx", "src/server/db.ts"),
      true,
    ).length,
  );
  assert.deepEqual(
    importViolations(
      edge(
        "src/features/auth/ui/client.tsx",
        "src/server/modules/catalog/contracts.ts",
        "./contracts",
        true,
      ),
      true,
    ),
    [],
  );
});

test("runtime dependency cycles are found and type-only references do not create runtime cycles", () => {
  const forward = edge("a", "b"),
    backward = edge("b", "a");
  assert.deepEqual(findCycles([forward, backward]), [["a", "b", "a"]]);
  assert.deepEqual(findCycles([forward, { ...backward, typeOnly: true }]), []);
  assert.deepEqual(findCycles([forward, edge("b", "c")]), []);
});

test("pure-domain framework checks also follow indirect imports and Node builtin aliases", () => {
  const from = "src/server/modules/catalog/domain/price.ts";
  assert.ok(importViolations(edge(from, "", "fs")).length);
  assert.ok(importViolations(edge(from, "src/features/cart/rules.ts")).length);
  assert.deepEqual(
    findRuntimeLeaks(
      [edge(from, "bridge"), edge("bridge", "", "node:fs")],
      [from],
    ),
    [[from, "bridge", "node:fs"]],
  );
});

test("features expose explicit entry points and shared code stays independent", () => {
  const from = "src/features/cart/ui/cart-page.tsx";
  for (const to of [
    "src/features/catalog/model/types.ts",
    "src/features/catalog/fixtures/products.ts",
    "src/features/catalog/ui/product-card.tsx",
  ])
    assert.ok(importViolations(edge(from, to)).length);
  for (const entry of ["index", "ui", "client", "server"])
    assert.deepEqual(
      importViolations(edge(from, `src/features/catalog/${entry}.ts`)),
      [],
    );
  for (const entry of ["client/page", "server/product"])
    assert.deepEqual(
      importViolations(edge(from, `src/features/catalog/${entry}.ts`)),
      [],
    );
  assert.ok(
    importViolations(edge(from, "src/features/catalog/server/internal/view.ts"))
      .length,
  );
  assert.deepEqual(
    importViolations(edge(from, "src/features/cart/model/rules.ts")),
    [],
  );
  assert.ok(importViolations(edge(from, "src/app/layout.tsx")).length);
  assert.ok(
    importViolations(
      edge("src/components/brand.tsx", "src/features/catalog/index.ts"),
    ).length,
  );
  assert.ok(
    importViolations(edge("src/lib/format.ts", "src/server/db.ts")).length,
  );
});

test("pure feature entry points cannot pull in UI and client entries cannot load server screens", () => {
  assert.ok(
    importViolations(
      edge("src/features/catalog/model/selectors.ts", "", "next/navigation"),
    ).length,
  );
  assert.ok(
    importViolations(
      edge("src/features/catalog/index.ts", "src/features/catalog/client.ts"),
    ).length,
  );
  assert.ok(
    importViolations(
      edge("src/features/auth/client.ts", "src/features/auth/server.ts"),
      true,
    ).length,
  );
  assert.ok(
    importViolations(
      edge("src/features/auth/client.ts", "src/features/auth/server/admin.ts"),
      true,
    ).length,
  );
  assert.deepEqual(
    importViolations(
      edge("src/features/catalog/model/selectors.ts", "src/lib/format.ts"),
    ),
    [],
  );
  assert.deepEqual(
    findRuntimeLeaks(
      [
        edge("src/features/catalog/index.ts", "bridge"),
        edge("bridge", "", "react"),
      ],
      ["src/features/catalog/index.ts"],
    ),
    [["src/features/catalog/index.ts", "bridge", "react"]],
  );
});
