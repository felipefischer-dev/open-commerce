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
