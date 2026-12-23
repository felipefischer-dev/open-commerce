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
  R2_ACCOUNT_ID: optionalEnvString,
  R2_BUCKET: optionalEnvString,
  R2_ACCESS_KEY_ID: optionalEnvString,
  R2_SECRET_ACCESS_KEY: optionalEnvString,
  R2_ENDPOINT: optionalEnvString.pipe(z.url("R2_ENDPOINT inválida").optional()),
  MERCADO_PAGO_ACCESS_TOKEN: optionalEnvString,
  MERCADO_PAGO_WEBHOOK_SECRET: optionalEnvString,
  STORE_URL: optionalEnvString
    .pipe(
      z.url({ protocol: /^https?$/, error: "STORE_URL inválida" }).optional(),
    )
    .transform((value) => value?.replace(/\/+$/, "")),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const message = parsed.error.issues.map((issue) => issue.message).join("\n");
  throw new Error(`Variáveis de ambiente inválidas:\n${message}`);
}

export const env = parsed.data;

export interface StorageConfig {
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  endpoint: string;
  forcePathStyle: boolean;
}

function loadStorageConfig(): StorageConfig | null {
  const accountId = env.R2_ACCOUNT_ID;
  const bucket = env.R2_BUCKET;
  const accessKeyId = env.R2_ACCESS_KEY_ID;
  const secretAccessKey = env.R2_SECRET_ACCESS_KEY;

  if (!accountId && !bucket && !accessKeyId && !secretAccessKey) return null;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) {
    const missing = Object.entries({
      R2_ACCOUNT_ID: accountId,
      R2_BUCKET: bucket,
      R2_ACCESS_KEY_ID: accessKeyId,
      R2_SECRET_ACCESS_KEY: secretAccessKey,
    }).flatMap(([name, value]) => (value ? [] : [name]));
    throw new Error(
      `Configuração do R2 incompleta no arquivo .env. Falta: ${missing.join(", ")}. Preencha as quatro variáveis ou deixe todas em branco.`,
    );
  }

  return {
    bucket,
    accessKeyId,
    secretAccessKey,
    endpoint:
      env.R2_ENDPOINT ?? `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: env.R2_ENDPOINT !== undefined,
  };
}

/** `null` quando o R2 não foi configurado: só o envio de fotos fica desligado. */
export const storageConfig = loadStorageConfig();

export interface PaymentConfig {
  accessToken: string;
  webhookSecret: string;
  /** Endereço público da loja, sem barra no fim. */
  storeUrl: string;
}

function loadPaymentConfig(): PaymentConfig | null {
  const accessToken = env.MERCADO_PAGO_ACCESS_TOKEN;
  const webhookSecret = env.MERCADO_PAGO_WEBHOOK_SECRET;
  const storeUrl = env.STORE_URL;

  // Só o endereço da loja, sem as chaves, é uma configuração válida.
  if (!accessToken && !webhookSecret) return null;
  if (!accessToken || !webhookSecret || !storeUrl) {
    const missing = Object.entries({
      MERCADO_PAGO_ACCESS_TOKEN: accessToken,
      MERCADO_PAGO_WEBHOOK_SECRET: webhookSecret,
      STORE_URL: storeUrl,
    }).flatMap(([name, value]) => (value ? [] : [name]));
    throw new Error(
      `Configuração do Mercado Pago incompleta no arquivo .env. Falta: ${missing.join(", ")}. Preencha as três variáveis ou deixe as duas chaves em branco.`,
    );
  }

  return { accessToken, webhookSecret, storeUrl };
}

/** `null` quando o Mercado Pago não foi configurado: a loja não fecha pedidos. */
export const paymentConfig = loadPaymentConfig();
