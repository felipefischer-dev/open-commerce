export class HttpError extends Error {
  public readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

export function httpError(statusCode: number, message: string): HttpError {
  return new HttpError(statusCode, message);
}

/**
 * Motivo que pode ir para o log. A mensagem só entra quando é nossa: a de uma
 * biblioteca pode repetir chave, endereço ou dados de quem comprou.
 */
export function failureReason(error: unknown): string {
  if (error instanceof HttpError) return error.message;
  if (!(error instanceof Error)) return "erro desconhecido";
  const code = "code" in error ? error.code : undefined;
  return typeof code === "string" || typeof code === "number"
    ? `${error.name} (${code})`
    : error.name;
}

/**
 * Repete uma vez a gravação que perdeu a corrida para criar o documento:
 * na segunda tentativa ele já existe.
 */
export async function retryOnDuplicateKey<T>(
  field: string,
  write: () => Promise<T>,
): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!isDuplicateKey(error, field)) throw error;
    return write();
  }
}

/** Gravação recusada pelo índice único desse campo. */
export function isDuplicateKey(error: unknown, field: string): boolean {
  if (typeof error !== "object" || error === null) return false;
  if (!("code" in error) || error.code !== 11000) return false;
  if (!("keyPattern" in error)) return false;
  const { keyPattern } = error;
  return (
    typeof keyPattern === "object" && keyPattern !== null && field in keyPattern
  );
}
