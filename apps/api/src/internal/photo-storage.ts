import { randomUUID } from "node:crypto";
import { discardObjects, putObject } from "../infra/storage.js";
import { MEDIA_CONTENT_TYPE, mediaKeys } from "../utils/media.js";
import { processImage } from "./image-processing.js";

export interface StoredPhoto {
  /** Nome do arquivo no bucket, sem o sufixo de tamanho. */
  fileId: string;
  width: number;
  height: number;
}

/** Apaga os dois tamanhos. Uma falha do R2 vira log e não chega a quem chamou. */
export async function discardPhoto(fileId: string): Promise<void> {
  await discardObjects(Object.values(mediaKeys(fileId)));
}

/** Processa a foto e grava os dois tamanhos, ou nenhum. */
export async function storePhoto(content: Buffer): Promise<StoredPhoto> {
  const image = await processImage(content);
  const fileId = randomUUID();
  const keys = mediaKeys(fileId);

  // Espera os dois envios: apagar com um deles em andamento deixaria sobra.
  const results = await Promise.allSettled([
    putObject({
      key: keys.large,
      body: image.large,
      contentType: MEDIA_CONTENT_TYPE,
    }),
    putObject({
      key: keys.thumb,
      body: image.thumb,
      contentType: MEDIA_CONTENT_TYPE,
    }),
  ]);
  for (const result of results) {
    if (result.status === "rejected") {
      await discardPhoto(fileId);
      throw result.reason;
    }
  }
  return { fileId, width: image.width, height: image.height };
}
