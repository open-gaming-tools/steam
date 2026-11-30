import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // One React in the tests: the stand-in of the client's tree draws with it.
    dedupe: ["react", "react-dom"],
  },
  test: {
    // The reader walks React's records on DOM nodes.
    environment: "jsdom",
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
  },
});
