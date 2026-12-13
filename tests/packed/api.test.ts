// The public declarations of both entries, kept in `api/` without their comments so a change of
// surface shows in review, and each export of the main entry documented. `vitest run --project
// packed -u` rewrites the files in `api/`.
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { flatDeclarations } from "./declarations";
import { installed } from "./installed";

const API = join(import.meta.dirname, "..", "..", "api");
const ENTRIES = [
  ["index", "steam.d.ts"],
  ["engine", "engine.d.ts"],
] as const;

const declarationsOf = (name: string, extension: "d.ts" | "d.cts") =>
  flatDeclarations(join(installed, "dist", `${name}.${extension}`));

const main = join(installed, "dist", "index.d.ts");
const program = ts.createProgram([main], { strict: true, noEmit: true, skipLibCheck: true });
const checker = program.getTypeChecker();
const own = (symbol: ts.Symbol) =>
  symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
const entry = checker.getSymbolAtLocation(program.getSourceFile(main) as ts.Node) as ts.Symbol;
const exported = checker
  .getExportsOfModule(entry)
  .map((symbol) => [symbol.name, own(symbol)] as const);

const undocumented = (symbol: ts.Symbol) =>
  ts.displayPartsToString(symbol.getDocumentationComment(checker)).trim() === "";

const MEMBER = ts.SymbolFlags.Property | ts.SymbolFlags.Method;
const membersOf = (symbol: ts.Symbol): ts.Symbol[] =>
  symbol.flags & ts.SymbolFlags.Interface
    ? [...(symbol.members?.values() ?? [])].filter((member) => member.flags & MEMBER)
    : [];

// The functions a caller starts from, each shown with an example.
const STARTS = [
  "createAccountStore",
  "createAppDetailsStore",
  "createAppLifecycle",
  "createAppStore",
  "createBattery",
  "createClientAddresses",
  "createClientSettings",
  "createClientTexts",
  "createClientUi",
  "createCollectionStore",
  "createCompatibilityMark",
  "createControllers",
  "createDownloadQueue",
  "createFriendStore",
  "createMainWindow",
  "createQuickAccessSections",
  "createRoamingStorage",
  "createScreenshots",
  "createSystemInfo",
];
const withExample = (name: string) =>
  exported.some(
    ([exportedName, symbol]) =>
      exportedName === name && symbol.getJsDocTags(checker).some((tag) => tag.name === "example"),
  );

describe("the public declarations", () => {
  it.each(ENTRIES)("of %s match the API file", async (name, file) => {
    await expect(declarationsOf(name, "d.ts")).toMatchFileSnapshot(join(API, file));
  });

  it.each(ENTRIES)("of %s are the same for an ES module and for CommonJS", (name) => {
    expect(declarationsOf(name, "d.cts")).toBe(declarationsOf(name, "d.ts"));
  });

  it("document every export of the main entry", () => {
    const bare = exported.filter(([, symbol]) => undocumented(symbol)).map(([name]) => name);
    expect(bare).toEqual([]);
  });

  it("document every member of an interface the main entry exports", () => {
    const bare = exported.flatMap(([name, symbol]) =>
      membersOf(symbol)
        .filter(undocumented)
        .map((member) => `${name}.${member.name}`),
    );
    expect(bare).toEqual([]);
  });

  it("show an example on each function a caller starts from", () => {
    expect(STARTS.filter((name) => !withExample(name))).toEqual([]);
  });
});
