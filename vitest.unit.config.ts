import path from "node:path";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  resolve: {
    alias: {
      "server-only": path.resolve("tests/empty-module.ts"),
    },
  },
  test: {
    environment: "node",
    fileParallelism: false,
    include: ["tests/private-upload.test.ts"],
  },
});
