import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["**/node_modules/**", "**/*.dbtest.ts", ".next/**"],
    // Node by default: almost everything here is server-side logic, and jsdom is
    // both slower and a worse model of the runtime those modules actually run in.
    // Component tests opt in per file with a `// @vitest-environment jsdom`
    // docblock. `environmentMatchGlobs` would express the same rule centrally, but
    // it is deprecated in vitest 3 and prints a deprecation line on every single
    // run — the docblock is its documented replacement for a handful of files.
    environment: "node",
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
