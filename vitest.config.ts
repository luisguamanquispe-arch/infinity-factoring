import path from "node:path";
import { config } from "dotenv";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

config({ path: ".env.test", override: true });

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
    globalSetup: ["./tests/global-setup.ts"],
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
