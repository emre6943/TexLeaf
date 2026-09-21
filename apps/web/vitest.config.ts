import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

// The Docker image builds with NODE_ENV=production (it IS the runtime image) and
// runs the unit suite as a build step inside it. Left alone, Vite then resolves
// `react` to its production build, which does not export `act` —
// @testing-library/react dies with "React.act is not a function" in the image and
// nowhere else. Tests are tests whatever the surrounding build is, so pin it here;
// this runs while the config module loads, long before any test file is resolved.
(process.env as Record<string, string>).NODE_ENV = "test";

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
