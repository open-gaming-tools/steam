import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The modules a source imports from outside the package.
const outsideImports = (code: string) =>
  [...code.matchAll(/\bfrom\s+"([^"]+)"/g)]
    .map((match) => match[1])
    .filter((name) => !name?.startsWith("./"));

describe("the package's dependencies", () => {
  it("imports nothing from outside the package", () => {
    for (const file of readdirSync("src"))
      expect(outsideImports(readFileSync(`src/${file}`, "utf8")), file).toEqual([]);
    expect(outsideImports('import type { A } from "react";\n')).toEqual(["react"]);
  });

  it("names no runtime or peer dependency", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    expect(manifest.dependencies ?? {}).toEqual({});
    expect(manifest.peerDependencies ?? {}).toEqual({});
  });
});
