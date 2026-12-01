import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // The reader walks React's records on DOM nodes.
    environment: "jsdom",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
