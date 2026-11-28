import { builtinModules } from "node:module";

export interface ImportEdge {
  from: string;
  to?: string;
  specifier: string;
  typeOnly: boolean;
}

const moduleInfo = (file: string) =>
  file.match(/^src\/server\/modules\/([^/]+)\/(.+)$/);
const builtins = new Set(
  builtinModules.map((name) => name.replace(/^node:/, "")),
);
export const runtimeDependency = (specifier: string) =>
  builtins.has(specifier.replace(/^node:/, "")) ||
  /^(?:@prisma\/|@\/generated\/|next(?:\/|$)|react(?:\/|$)|node:|server-only$)/.test(
    specifier,
  );

export function importViolations(edge: ImportEdge, client = false): string[] {
  const { from, to = "", specifier, typeOnly } = edge;
  const errors: string[] = [];
  const origin = moduleInfo(from);
  const target = moduleInfo(to);
  if (origin && /^src\/(features|app|components)\//.test(to))
    errors.push("Business modules cannot depend on UI features or transports.");
  if (
    client &&
    !typeOnly &&
    (to.startsWith("src/server/") || to.startsWith("src/generated/"))
  )
    errors.push("Client code cannot import server runtime.");
  if (
    target &&
    (!origin || origin[1] !== target[1]) &&
    !["index.ts", "contracts.ts"].includes(target[2])
  )
    errors.push("Use the public module entry point or contracts.");
  if (origin && to.startsWith("src/server/workflows/"))
    errors.push("Modules cannot depend on workflows.");
  if (
    from.startsWith("src/server/shared/") &&
    /src\/server\/(modules|workflows)\//.test(to)
  )
    errors.push("Shared primitives cannot depend on business modules.");
  if (origin && /^(domain\/|application\/|contracts\.ts$)/.test(origin[2])) {
    if (
      runtimeDependency(specifier) ||
      to.startsWith("src/generated/") ||
      to === "src/server/db.ts"
    )
      errors.push(
        "Domain/application/contracts cannot depend on runtime frameworks or ORM.",
      );
    if (target && target[2].startsWith("infrastructure/"))
      errors.push("Depend on a port, not infrastructure.");
    if (
      origin[2].startsWith("domain/") &&
      target &&
      target[2].startsWith("application/")
    )
      errors.push("Domain cannot depend on application.");
  }
  return errors;
}

export function findRuntimeLeaks(
  edges: ImportEdge[],
  roots: string[],
): string[][] {
  const graph = new Map<string, ImportEdge[]>();
  for (const edge of edges)
    if (!edge.typeOnly)
      graph.set(edge.from, [...(graph.get(edge.from) ?? []), edge]);
  const leaks: string[][] = [];
  for (const root of roots) {
    const visited = new Set<string>();
    function visit(file: string, chain: string[]) {
      if (visited.has(file)) return;
      visited.add(file);
      for (const edge of graph.get(file) ?? []) {
        if (
          runtimeDependency(edge.specifier) ||
          edge.to?.startsWith("src/generated/")
        )
          leaks.push([...chain, edge.specifier]);
        else if (edge.to) visit(edge.to, [...chain, edge.to]);
      }
    }
    visit(root, [root]);
  }
  return leaks;
}

export function findCycles(edges: ImportEdge[]): string[][] {
  const graph = new Map<string, string[]>();
  for (const edge of edges)
    if (edge.to && !edge.typeOnly)
      graph.set(edge.from, [...(graph.get(edge.from) ?? []), edge.to]);
  const done = new Set<string>();
  const active = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  function visit(node: string) {
    if (active.has(node)) {
      cycles.push([...stack.slice(stack.indexOf(node)), node]);
      return;
    }
    if (done.has(node)) return;
    active.add(node);
    stack.push(node);
    for (const next of graph.get(node) ?? []) visit(next);
    stack.pop();
    active.delete(node);
    done.add(node);
  }
  for (const node of graph.keys()) visit(node);
  return cycles;
}
