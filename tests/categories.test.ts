import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ENGINE = join(import.meta.dirname, "..", "src", "engine.ts");

const hasCategory = (symbol: ts.Symbol) =>
  (symbol.declarations ?? []).some((node) =>
    ts.getJSDocTags(node).some((tag) => tag.tagName.text === "category"),
  );

describe("the engine entry", () => {
  // Its reference lists the exports by category, so one without a category would go unlisted.
  it("gives every export a category", () => {
    const program = ts.createProgram([ENGINE], { noEmit: true, skipLibCheck: true, types: [] });
    const checker = program.getTypeChecker();
    const source = program.getSourceFile(ENGINE);
    const module = source && checker.getSymbolAtLocation(source);
    const exported = module ? checker.getExportsOfModule(module) : [];
    const missing = exported.filter((symbol) => !hasCategory(checker.getAliasedSymbol(symbol)));
    expect(exported.length).toBeGreaterThan(0);
    expect(missing.map((symbol) => symbol.name)).toEqual([]);
  }, 60_000);
});
