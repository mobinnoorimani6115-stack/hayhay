import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  findCycles,
  findRuntimeLeaks,
  importViolations,
  isServerRuntime,
  type ImportEdge,
} from "./architecture-rules";

const root = process.cwd();
const normalize = (value: string) =>
  path.relative(root, value).replaceAll("\\", "/");
const config = ts.readConfigFile(
  path.join(root, "tsconfig.json"),
  ts.sys.readFile,
);
if (config.error) throw new Error("Cannot read tsconfig.json.");
const options = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  root,
).options;
const files = fs
  .readdirSync(path.join(root, "src"), { recursive: true })
  .filter(
    (file) =>
      /\.(ts|tsx)$/.test(String(file)) &&
      !String(file).replaceAll("\\", "/").startsWith("generated/"),
  );
const edges: ImportEdge[] = [];
const clients = new Set<string>();
const violations: string[] = [];
for (const file of files) {
  const full = path.join(root, "src", String(file));
  const source = ts.createSourceFile(
    full,
    fs.readFileSync(full, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  const from = normalize(full);
  const client = source.statements.some(
    (node) =>
      ts.isExpressionStatement(node) &&
      ts.isStringLiteral(node.expression) &&
      node.expression.text === "use client",
  );
  if (client) clients.add(from);
  function add(specifier: string, typeOnly: boolean) {
    const resolved = ts.resolveModuleName(
      specifier,
      full,
      options,
      ts.sys,
    ).resolvedModule;
    const to =
      resolved && !resolved.isExternalLibraryImport
        ? normalize(resolved.resolvedFileName)
        : undefined;
    const edge = { from, to, specifier, typeOnly };
    edges.push(edge);
    for (const message of importViolations(edge, client))
      violations.push(`${from} -> ${specifier}: ${message}`);
    const localAsset =
      /\.(css|svg|png|jpg|webp|woff2?)$/.test(specifier) &&
      fs.existsSync(
        specifier.startsWith("@/")
          ? path.join(root, "src", specifier.slice(2))
          : path.resolve(path.dirname(full), specifier),
      );
    if (
      (specifier.startsWith("@/") || specifier.startsWith(".")) &&
      !resolved &&
      !localAsset
    )
      violations.push(`${from}: unresolved local import ${specifier}`);
  }
  function visit(node: ts.Node) {
    if (
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const clause = node.importClause;
      const allNamedTypes =
        clause?.namedBindings &&
        ts.isNamedImports(clause.namedBindings) &&
        clause.namedBindings.elements.length > 0 &&
        clause.namedBindings.elements.every((part) => part.isTypeOnly);
      add(
        node.moduleSpecifier.text,
        Boolean(clause?.isTypeOnly || (!clause?.name && allNamedTypes)),
      );
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      const allTypes =
        node.exportClause &&
        ts.isNamedExports(node.exportClause) &&
        node.exportClause.elements.length > 0 &&
        node.exportClause.elements.every((part) => part.isTypeOnly);
      add(node.moduleSpecifier.text, node.isTypeOnly || Boolean(allTypes));
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === "require"))
    ) {
      if (node.arguments.length === 1 && ts.isStringLiteral(node.arguments[0]))
        add(node.arguments[0].text, false);
      else
        violations.push(
          `${from}: non-literal module loading cannot be checked.`,
        );
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
for (const cycle of findCycles(edges))
  violations.push(`Runtime import cycle: ${cycle.join(" -> ")}`);
const pureRoots = [
  ...new Set(
    edges
      .map((edge) => edge.from)
      .filter(
        (file) =>
          file.includes("/domain/") ||
          file.endsWith("/contracts.ts") ||
          /^src\/features\/[^/]+\/(model\/|index\.ts$)/.test(file),
      ),
  ),
];
for (const leak of findRuntimeLeaks(edges, pureRoots))
  violations.push(`Pure domain/contract runtime leak: ${leak.join(" -> ")}`);
// Client dependencies are checked transitively, not just at the first import.
const graph = new Map<string, string[]>();
for (const edge of edges)
  if (edge.to && !edge.typeOnly)
    graph.set(edge.from, [...(graph.get(edge.from) ?? []), edge.to]);
for (const client of clients) {
  const visited = new Set<string>();
  const queue = [...(graph.get(client) ?? [])];
  while (queue.length) {
    const next = queue.pop()!;
    if (visited.has(next)) continue;
    visited.add(next);
    if (isServerRuntime(next))
      violations.push(
        `${client}: transitive server runtime dependency ${next}`,
      );
    queue.push(...(graph.get(next) ?? []));
  }
}
if (violations.length) {
  console.error(violations.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `Architecture verified: ${files.length} source files, ${edges.length} import edges, no boundary violations or runtime cycles.`,
  );
