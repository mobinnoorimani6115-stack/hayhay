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
        "src/components/client.tsx",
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
