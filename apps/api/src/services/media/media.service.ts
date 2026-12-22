import { getObject } from "../../infra/storage.js";
import { httpError } from "../../utils/errors.js";
import { isMediaFile, mediaKey } from "../../utils/media.js";

export async function read(file: string): Promise<Buffer> {
  const content = isMediaFile(file) ? await getObject(mediaKey(file)) : null;
  if (!content) throw httpError(404, "Foto não encontrada");
  return content;
}

export * as MediaService from "./media.service.js";
