import { putObject } from "../infra/storage.js";
import { MEDIA_CONTENT_TYPE, type MediaVariants } from "../utils/media.js";
import type { ProcessedImage } from "./image-processing.js";

export async function uploadBoth(
  keys: MediaVariants,
  image: ProcessedImage,
): Promise<void> {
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
    if (result.status === "rejected") throw result.reason;
  }
}
