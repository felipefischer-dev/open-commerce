import { deleteObject, putObject } from "../infra/storage.js";
import { MEDIA_CONTENT_TYPE, type MediaVariants } from "../utils/media.js";
import type { ProcessedImage } from "./image-processing.js";

/** Espera todos terminarem antes de lançar a primeira falha. */
async function settleAll(operations: Promise<void>[]): Promise<void> {
  for (const result of await Promise.allSettled(operations)) {
    if (result.status === "rejected") throw result.reason;
  }
}

export async function uploadBoth(
  keys: MediaVariants,
  image: ProcessedImage,
): Promise<void> {
  // Espera os dois envios: apagar com um deles em andamento deixaria sobra.
  await settleAll([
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
}

/** Lança a falha do R2. Repetir é seguro: apagar o que já não existe dá certo. */
export async function deleteBoth(keys: MediaVariants): Promise<void> {
  await settleAll([deleteObject(keys.large), deleteObject(keys.thumb)]);
}
