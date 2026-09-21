import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/**/*.dbtest.ts"],
    environment: "node",
    fileParallelism: false,
    // No .dbtest.ts files exist until Task 2; an empty run is success, not failure.
    passWithNoTests: true,
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
