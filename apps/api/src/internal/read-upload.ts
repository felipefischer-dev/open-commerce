import type { FastifyRequest } from "fastify";
import { HttpError, httpError } from "../utils/errors.js";

function errorCode(error: unknown): unknown {
  return typeof error === "object" && error !== null && "code" in error
    ? error.code
    : undefined;
}

/** Lê a única foto de um envio multipart. */
export async function readPhotoUpload(
  request: FastifyRequest,
): Promise<Buffer> {
  if (!request.isMultipart()) throw httpError(400, "Envie uma foto");

  try {
    const file = await request.file();
    const buffer = await file?.toBuffer();
    if (!buffer || buffer.length === 0) throw httpError(400, "Envie uma foto");
    return buffer;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const code = errorCode(error);
    if (code === "FST_REQ_FILE_TOO_LARGE") {
      throw httpError(413, "A foto passa do limite de 10 MB");
    }
    // Chegou um campo de texto no lugar da foto.
    if (code === "FST_FIELDS_LIMIT") throw httpError(400, "Envie uma foto");
    if (typeof code === "string" && code.startsWith("FST_")) throw error;
    // O parser lança erros sem status quando o corpo chega malformado.
    throw httpError(400, "O envio da foto chegou incompleto. Tente de novo.");
  }
}
