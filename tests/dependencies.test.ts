import { readFileSync, readdirSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const textOf = (node: ts.Node | undefined): string =>
  node && ts.isStringLiteralLike(node) ? node.text : "(computed)";

const isLoad = (call: ts.CallExpression): boolean =>
  call.expression.kind === ts.SyntaxKind.ImportKeyword ||
  (ts.isIdentifier(call.expression) && call.expression.text === "require");

const declared = (node: ts.Node) =>
  (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier
    ? textOf(node.moduleSpecifier)
    : undefined;
const loaded = (node: ts.Node) =>
  ts.isCallExpression(node) && isLoad(node) ? textOf(node.arguments[0]) : undefined;
const referenced = (node: ts.Node) =>
  ts.isExternalModuleReference(node) ? textOf(node.expression) : undefined;
const typed = (node: ts.Node) =>
  ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
    ? textOf(node.argument.literal)
    : undefined;

// The module a node names: an import or a re-export, `import()`, `require`, `import x =
// require()` and the module of an import type. A specifier that is no plain text reads as
// computed, which no rule lets through.
const moduleOf = (node: ts.Node): string | undefined =>
  [declared, loaded, referenced, typed].map((read) => read(node)).find(Boolean);

// The modules a source names from outside the package, read off its syntax tree.
function outsideImports(code: string): string[] {
  const source = ts.createSourceFile("source.tsx", code, ts.ScriptTarget.Latest, true);
  const named: string[] = [];
  const visit = (node: ts.Node): void => {
    const module = moduleOf(node);
    if (module !== undefined && !module.startsWith("./")) named.push(module);
    ts.forEachChild(node, visit);
  };
  visit(source);
  return named;
}

describe("the package's dependencies", () => {
  it("imports nothing from outside the package", () => {
    for (const file of readdirSync("src"))
      expect(outsideImports(readFileSync(`src/${file}`, "utf8")), file).toEqual([]);
    expect(outsideImports('import { a } from "./a";\nexport { b } from "./b";\n')).toEqual([]);
  }, 60_000);

  it("fails on every way a source names another module", () => {
    const forms = [
      'import { A } from "react";',
      'import type { A } from "react";',
      'import "react";',
      'const loaded = import("react");',
      'export { A } from "react";',
      'export * from "react";',
      'const loaded = require("react");',
      'import loaded = require("react");',
      'type A = import("react").ReactNode;',
    ];
    for (const form of forms) expect(outsideImports(form), form).toEqual(["react"]);
    expect(outsideImports("const loaded = import(name);")).toEqual(["(computed)"]);
  });

  it("names no runtime or peer dependency", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    expect(manifest.dependencies ?? {}).toEqual({});
    expect(manifest.peerDependencies ?? {}).toEqual({});
  });
});
