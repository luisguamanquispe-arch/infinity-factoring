import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  APP_ORIGIN: z.string().url(),
  SESSION_ABSOLUTE_SECONDS: z.coerce.number().int().positive().default(28800),
  SESSION_IDLE_SECONDS: z.coerce.number().int().positive().default(1800),
  PASSWORD_RESET_SECONDS: z.coerce.number().int().positive().default(1200),
  PASSWORD_RESET_DELIVERY: z.enum(["none", "log"]).default("none"),
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  FILE_STORAGE_PATH: z.string().min(1).default(".data/private-files"),
});

export type AppConfig = z.infer<typeof envSchema>;

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!cached) {
    cached = envSchema.parse(process.env);
  }
  return cached;
}

const seedPasswords = [
  "SEED_PLATFORM_PASSWORD",
  "SEED_TENANT_ADMIN_PASSWORD",
  "SEED_OPERATOR_PASSWORD",
  "SEED_CLIENT_PASSWORD",
] as const;

export function assertProcessSafety(): void {
  if (process.env.NODE_ENV === "production" && process.env.PASSWORD_RESET_DELIVERY === "log") {
    throw new Error("PASSWORD_RESET_DELIVERY=log no está permitido en producción.");
  }
  if (!process.env.NEXT_RUNTIME) return;
  const loadedSeed = seedPasswords.some((name) => process.env[name]);
  if (process.env.DATABASE_URL_MIGRATE || process.env.INFINITY_ALLOW_ADMIN_DB === "1" || loadedSeed) {
    throw new Error("El proceso de Next no debe cargar credenciales de migración ni de semilla.");
  }
}
