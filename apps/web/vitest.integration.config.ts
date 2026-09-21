import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/**/*.dbtest.ts"],
    environment: "node",
    fileParallelism: false,
  },
  resolve: { alias: { "@": path.resolve(__dirname) } },
});
