// Where the packed package lies, and its entries as a caller loads them.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { inject } from "vitest";

export const folder = inject("packed");
export const installed = join(folder, "node_modules", "@open-gaming-tools", "steam");

type Entry = Record<string, unknown>;
type Condition = { readonly default: string };
const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
const importedFile = (entry: string): string =>
  join(installed, (manifest.exports[entry].import as Condition).default);

/** Both entries as ES modules, at the files the manifest's exports name for an import. */
export const imported = async (): Promise<{ main: Entry; engine: Entry }> => ({
  main: await import(/* @vite-ignore */ importedFile(".")),
  engine: await import(/* @vite-ignore */ importedFile("./engine")),
});

const require = createRequire(join(folder, "consumer.cjs"));

/** Both entries as CommonJS, by name. */
export const required = (): { main: Entry; engine: Entry } => ({
  main: require("@open-gaming-tools/steam"),
  engine: require("@open-gaming-tools/steam/engine"),
});
