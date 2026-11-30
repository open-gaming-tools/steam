import { defineConfig } from "tsdown";

// Two entries: the reader a plugin uses, and the engine a host composes its own port from.
export default defineConfig({
  entry: { index: "src/index.ts", engine: "src/engine.ts" },
  format: ["esm", "cjs"],
  platform: "neutral",
  target: "es2020",
  // Declarations through the TypeScript 6 API (the `typescript` alias); TS 7 only typechecks.
  dts: { generator: "tsc" },
  sourcemap: false,
  clean: true,
  treeshake: true,
  minify: false,
  // `.js` / `.cjs` and `.d.ts` / `.d.cts`, as the exports map expects.
  fixedExtension: false,
  // A plugin that bundles the package keeps its MIT notice.
  banner: { js: "/*! @open-gaming-tools/steam | MIT */" },
  outputOptions: { comments: { legal: true, annotation: true, jsdoc: false } },
});
