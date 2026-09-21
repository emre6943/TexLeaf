import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/**/*.dbtest.ts"],
    environment: "node",
    fileParallelism: false,
    // Keeps a fresh checkout green before any *.dbtest.ts file exists. The trade-off is
    // that a broken `include` glob also reads green, so check the run reports the tests
    // you expect rather than trusting the exit code alone.
    passWithNoTests: true,
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
