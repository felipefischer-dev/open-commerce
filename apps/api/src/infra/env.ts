import { fileURLToPath } from "node:url";
import { z } from "zod";

const envPath = fileURLToPath(new URL("../../../../.env", import.meta.url));

try {
  process.loadEnvFile(envPath);
} catch (error) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  if (code !== "ENOENT") throw error;
}

/** String vazia ou ausente vira `undefined`. */
const optionalEnvString = z
  .string()
  .optional()
  .transform((value) => (value === "" ? undefined : value));

const envSchema = z.object({
  MONGODB_URI: z
    .string("Defina MONGODB_URI no arquivo .env")
    .min(1, "Defina MONGODB_URI no arquivo .env"),
  JWT_SECRET: z
    .string("Defina JWT_SECRET no arquivo .env")
    .min(32, "JWT_SECRET precisa ter pelo menos 32 caracteres"),
  PORT: z
    .string()
    .optional()
    .transform((value) =>
      value === undefined || value === "" ? 3333 : Number(value),
    )
    .pipe(z.number("PORT inválida").int().positive("PORT inválida")),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  ADMIN_ORIGIN: z.url("ADMIN_ORIGIN inválida").default("http://localhost:5173"),
  TRUST_PROXY: optionalEnvString,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const message = parsed.error.issues.map((issue) => issue.message).join("\n");
  throw new Error(`Variáveis de ambiente inválidas:\n${message}`);
}

export const env = parsed.data;
