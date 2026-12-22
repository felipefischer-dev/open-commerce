import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { httpError } from "../utils/errors.js";
import { type StorageConfig, storageConfig } from "./env.js";

let client: S3Client | null = null;

function requireConfig(): StorageConfig {
  if (storageConfig === null) {
    throw httpError(
      503,
      "Para enviar fotos, configure o Cloudflare R2 no .env da API. Veja o README.",
    );
  }
  return storageConfig;
}

function getClient(config: StorageConfig): S3Client {
  // WHEN_REQUIRED tira os cabeçalhos extras de checksum, que nem todo
  // serviço compatível com S3 aceita.
  client ??= new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { connectionTimeout: 5_000, socketTimeout: 30_000 },
  });
  return client;
}

/** Só nome e mensagem: o objeto de erro do SDK pode carregar dados da requisição. */
function logFailure(action: string, key: string, error: unknown): void {
  const reason =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`Falha no R2 ao ${action} ${key}: ${reason}`);
}

function storageFailure(action: string, key: string, error: unknown) {
  logFailure(action, key, error);
  return httpError(
    502,
    "Não foi possível acessar o armazenamento de fotos. Tente de novo.",
  );
}

export function isStorageEnabled(): boolean {
  return storageConfig !== null;
}

/** Lança 503 quando o R2 não está configurado. */
export function assertStorageEnabled(): void {
  requireConfig();
}

export async function putObject(input: {
  key: string;
  body: Buffer;
  contentType: string;
}): Promise<void> {
  const config = requireConfig();
  try {
    await getClient(config).send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: input.key,
        Body: input.body,
        ContentType: input.contentType,
        ContentLength: input.body.length,
      }),
    );
  } catch (error) {
    throw storageFailure("gravar", input.key, error);
  }
}

/** `null` quando a chave não existe. */
export async function getObject(key: string): Promise<Buffer | null> {
  const config = requireConfig();
  try {
    const { Body } = await getClient(config).send(
      new GetObjectCommand({ Bucket: config.bucket, Key: key }),
    );
    if (!Body) throw new Error("Resposta sem conteúdo");
    return Buffer.from(await Body.transformToByteArray());
  } catch (error) {
    if (error instanceof NoSuchKey) return null;
    throw storageFailure("ler", key, error);
  }
}

export async function deleteObject(key: string): Promise<void> {
  const config = requireConfig();
  try {
    await getClient(config).send(
      new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
    );
  } catch (error) {
    throw storageFailure("apagar", key, error);
  }
}

/** Apaga o que der. Uma falha vira log com a chave e não chega a quem chamou. */
export async function discardObjects(keys: string[]): Promise<void> {
  await Promise.all(
    keys.map(async (key) => {
      try {
        await deleteObject(key);
      } catch (error) {
        // A falha do R2 já foi registrada; falta o caso do R2 desligado.
        if (!isStorageEnabled()) logFailure("apagar", key, error);
      }
    }),
  );
}
