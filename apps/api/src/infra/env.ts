import { fileURLToPath } from "node:url";
import { isValidEmail } from "@open-commerce/shared";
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

function optionalEnvEmail(message: string) {
  return optionalEnvString.refine(
    (value) => value === undefined || isValidEmail(value),
    message,
  );
}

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
  MELHOR_ENVIO_TOKEN: optionalEnvString,
  MELHOR_ENVIO_EMAIL: optionalEnvEmail("MELHOR_ENVIO_EMAIL inválido"),
  MELHOR_ENVIO_SANDBOX: optionalEnvString
    .pipe(
      z
        .enum(["true", "false"], "MELHOR_ENVIO_SANDBOX aceita true ou false")
        .optional(),
    )
    .transform((value) => value === "true"),
  SMTP_HOST: optionalEnvString,
  SMTP_FROM: optionalEnvEmail(
    "SMTP_FROM inválido: use só o endereço, como pedidos@minhaloja.com.br",
  ),
  SMTP_PORT: optionalEnvString
    .transform((value) => (value === undefined ? 587 : Number(value)))
    .pipe(
      z
        .number("SMTP_PORT inválida")
        .int("SMTP_PORT inválida")
        .min(1, "SMTP_PORT inválida")
        .max(65_535, "SMTP_PORT inválida"),
    ),
  SMTP_USER: optionalEnvString,
  SMTP_PASSWORD: optionalEnvString,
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

export interface FreightConfig {
  token: string;
  sandbox: boolean;
  /** O Melhor Envio exige o nome do aplicativo e um e-mail de contato. */
  userAgent: string;
}

function loadFreightConfig(): FreightConfig | null {
  const token = env.MELHOR_ENVIO_TOKEN;
  const email = env.MELHOR_ENVIO_EMAIL;

  if (!token && !email) return null;
  if (!token || !email) {
    throw new Error(
      `Configuração do Melhor Envio incompleta no arquivo .env. Falta: ${token ? "MELHOR_ENVIO_EMAIL" : "MELHOR_ENVIO_TOKEN"}. Preencha as duas variáveis ou deixe as duas em branco.`,
    );
  }

  return {
    token,
    sandbox: env.MELHOR_ENVIO_SANDBOX,
    userAgent: `Open Commerce (${email})`,
  };
}

/** `null` quando o Melhor Envio não foi configurado: sem transportadora. */
export const freightConfig = loadFreightConfig();

export interface MailConfig {
  host: string;
  port: number;
  /** TLS desde a conexão, na porta 465. */
  implicitTls: boolean;
  /** Fora da 465, a senha só segue depois do STARTTLS. */
  requireStartTls: boolean;
  auth: { user: string; password: string } | null;
  from: string;
  /** Endereço público da loja, sem barra no fim. */
  storeUrl: string;
}

function isLoopback(host: string): boolean {
  return (
    host === "localhost" || host === "::1" || /^127(\.\d{1,3}){3}$/.test(host)
  );
}

function loadMailConfig(): MailConfig | null {
  const host = env.SMTP_HOST;
  const from = env.SMTP_FROM;
  const user = env.SMTP_USER;
  const password = env.SMTP_PASSWORD;
  const storeUrl = env.STORE_URL;

  // Só o endereço da loja ou a porta, sem o resto, não ligam os e-mails.
  if (!host && !from && !user && !password) return null;
  const missing = Object.entries({
    SMTP_HOST: host,
    SMTP_FROM: from,
    STORE_URL: storeUrl,
    // O usuário e a senha são opcionais, mas só juntos.
    ...(user || password ? { SMTP_USER: user, SMTP_PASSWORD: password } : {}),
  }).flatMap(([name, value]) => (value ? [] : [name]));
  if (!host || !from || !storeUrl || missing.length > 0) {
    throw new Error(
      `Configuração dos e-mails incompleta no arquivo .env. Falta: ${missing.join(", ")}. Preencha essas variáveis ou deixe todas as SMTP em branco.`,
    );
  }

  const implicitTls = env.SMTP_PORT === 465;
  return {
    host,
    port: env.SMTP_PORT,
    implicitTls,
    requireStartTls: !implicitTls && !isLoopback(host),
    auth: user && password ? { user, password } : null,
    from,
    storeUrl,
  };
}

/** `null` quando o SMTP não foi configurado: nenhum e-mail é enviado. */
export const mailConfig = loadMailConfig();
