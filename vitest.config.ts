import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The reader walks React's records on DOM nodes.
    environment: "jsdom",
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text", "html"],
    },
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/*.test.ts", "tests/*.test.tsx"] },
      },
      // The packed package in a folder of its own: run after `pnpm build`.
      {
        extends: true,
        test: {
          name: "packed",
          include: ["tests/packed/*.test.ts"],
          globalSetup: ["tests/packed/pack.ts"],
        },
      },
    ],
  },
});
