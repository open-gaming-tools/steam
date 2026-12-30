import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { folder, imported, installed, required } from "./installed";

const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((found) => found.isFile())
    .map((found) => relative(installed, join(found.parentPath, found.name)))
    .sort();

// The client's own objects on the global object, each a getter that notes a read.
const CLIENT_GLOBALS = ["SteamClient", "SteamUIStore", "appStore", "collectionStore"];

function trapClient(read: string[]): () => void {
  for (const name of CLIENT_GLOBALS)
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get: () => {
        read.push(name);
        return undefined;
      },
    });
  return () => {
    for (const name of CLIENT_GLOBALS) Reflect.deleteProperty(globalThis, name);
  };
}

const CONSUMER = join(import.meta.dirname, "consumer.tsx");

const CASTS = [
  ts.SyntaxKind.AsExpression,
  ts.SyntaxKind.TypeAssertionExpression,
  ts.SyntaxKind.NonNullExpression,
  ts.SyntaxKind.SatisfiesExpression,
];

// The casts a source makes: `as`, an angle-bracket assertion, `!` and `satisfies`.
function castsIn(code: string): string[] {
  const source = ts.createSourceFile("consumer.tsx", code, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (CASTS.includes(node.kind)) found.push(node.getText(source));
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

// The consumer compiled against the packed package and the React types alone.
function compileConsumer(): { problems: string[]; files: string[] } {
  const file = join(folder, "consumer.tsx");
  copyFileSync(CONSUMER, file);
  const program = ts.createProgram([file], {
    strict: true,
    noEmit: true,
    jsx: ts.JsxEmit.ReactJSX,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
    types: [],
  });
  const problems = ts
    .getPreEmitDiagnostics(program)
    .map((problem) => ts.flattenDiagnosticMessageText(problem.messageText, "\n"));
  const files = program.getSourceFiles().map((source) => relative(folder, source.fileName));
  return { problems, files };
}

const NAMES = join(import.meta.dirname, "readme-names.d.ts");

// Each example of the README as a file of its own, named by its line there.
function readmeExamples(): string[] {
  const dir = join(folder, "readme");
  mkdirSync(dir, { recursive: true });
  const readme = readFileSync(join(installed, "README.md"), "utf8");
  const files = Array.from(readme.matchAll(/^```tsx?\n([\s\S]*?)^```/gm), (block) => {
    const line = readme.slice(0, block.index).split("\n").length + 1;
    const file = join(dir, `line-${line}.tsx`);
    writeFileSync(file, `${block[1]}export {};\n`);
    return file;
  });
  const names = join(dir, "readme-names.d.ts");
  copyFileSync(NAMES, names);
  return [names, ...files];
}

function problemsIn(files: readonly string[]): string[] {
  const program = ts.createProgram(files, {
    strict: true,
    noEmit: true,
    jsx: ts.JsxEmit.React,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowUmdGlobalAccess: true,
    lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: ["react"],
    typeRoots: [join(folder, "node_modules", "@types")],
  });
  return ts.getPreEmitDiagnostics(program).map((problem) => {
    const file = problem.file ? relative(folder, problem.file.fileName) : "";
    return `${file}: ${ts.flattenDiagnosticMessageText(problem.messageText, "\n")}`;
  });
}

describe("the packed package", () => {
  it("reads nothing of the client and leaves no global, listener or timer as it is first imported", async () => {
    const globals = Object.getOwnPropertyNames(globalThis).sort();
    const read: string[] = [];
    const untrap = trapClient(read);
    const spies = [
      vi.spyOn(window, "addEventListener"),
      vi.spyOn(document, "addEventListener"),
      vi.spyOn(globalThis, "setTimeout"),
      vi.spyOn(globalThis, "setInterval"),
    ];
    await imported();
    required();
    untrap();

    expect(read).toEqual([]);
    expect(Object.getOwnPropertyNames(globalThis).sort()).toEqual(globals);
    for (const spy of spies) {
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });

  it("holds the build, the manifest and the four texts, and no test or source", () => {
    const files = filesUnder(installed);
    expect(files.filter((name) => !name.startsWith("dist/"))).toEqual([
      "CHANGELOG.md",
      "LICENSE",
      "PROVENANCE.md",
      "README.md",
      "package.json",
    ]);
    expect(
      files.filter((name) => name.startsWith("dist/") && !/\.(c?js|d\.c?ts)$/.test(name)),
    ).toEqual([]);
  });

  it("has no runtime dependency", () => {
    const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
    expect(manifest.dependencies).toBeUndefined();
    expect(manifest.peerDependencies).toBeUndefined();
  });

  it("gives the same exports as an ES module and as CommonJS", async () => {
    const esm = await imported();
    const cjs = required();
    expect(Object.keys(esm.main).sort()).toEqual(Object.keys(cjs.main).sort());
    expect(Object.keys(esm.engine).sort()).toEqual(Object.keys(cjs.engine).sort());
  });

  it("lets a consumer of its own draw the five typed members with no cast", () => {
    const source = readFileSync(CONSUMER, "utf8");
    const { problems, files } = compileConsumer();
    expect(problems).toEqual([]);
    expect(files).toContain("node_modules/@open-gaming-tools/steam/dist/index.d.ts");
    expect(castsIn(source)).toEqual([]);
  }, 60_000);

  it("compiles every example of its README", () => {
    const files = readmeExamples();
    expect(files.length).toBeGreaterThan(30);
    expect(problemsIn(files)).toEqual([]);
  }, 60_000);
});
