import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The repository's lint over these paths; the tests run at the root.
const lint = (...paths: string[]) =>
  spawnSync("node_modules/.bin/biome", ["lint", ...paths], { encoding: "utf8" });

// The lint's verdict on one file's text, written beside the sources for the run.
function lintText(code: string) {
  mkdirSync("lint-sample", { recursive: true });
  try {
    writeFileSync("lint-sample/other.ts", code);
    return lint("lint-sample/other.ts");
  } finally {
    rmSync("lint-sample", { recursive: true, force: true });
  }
}

describe("the one place that reads the global object", () => {
  it("fails the lint for a file that names it", () => {
    for (const name of ["globalThis", "window", "document", "navigator", "performance"]) {
      const refused = lintText(`export const read = () => String(${name});\n`);
      expect(refused.status, name).not.toBe(0);
      expect(refused.stderr + refused.stdout).toContain("noRestrictedGlobals");
    }
    const timer = "export const soon = (task: () => void) => setTimeout(task, 0);\n";
    expect(lintText(timer).status).not.toBe(0);
    const given = "export const title = (document: Document) => document.title;\n";
    expect(lintText(given).status).toBe(0);
  }, 60_000);

  it("passes the sources, where only the scope is let off", () => {
    expect(lint("src").status).toBe(0);
    const config = JSON.parse(readFileSync("biome.json", "utf8"));
    const off = config.overrides.flatMap((entry: { includes: string[] }) => entry.includes);
    expect(off.filter((path: string) => path.startsWith("src"))).toEqual(["src/scope.ts"]);
  });
});
