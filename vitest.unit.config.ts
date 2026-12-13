import path from "node:path";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

// La configuración de almacenamiento solo requiere estas variables; los tests unitarios no conectan a PostgreSQL.
process.env.DATABASE_URL ??= "postgresql://unit:unit@127.0.0.1:5432/unit";
process.env.APP_ORIGIN ??= "http://localhost:3000";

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
