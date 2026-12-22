const TOKEN_KEY = "open-commerce.token";

const rawApiUrl = import.meta.env.VITE_API_URL;
const apiUrl =
  rawApiUrl && rawApiUrl.length > 0 ? rawApiUrl : "http://localhost:3333";

const FALLBACK_ERROR = "Não foi possível falar com a API. Tente de novo.";

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body === "object" && body !== null && "message" in body) {
      const { message } = body;
      if (typeof message === "string" && message.length > 0) return message;
    }
  } catch {
    // Um proxy no meio do caminho pode responder sem JSON.
  }
  return FALLBACK_ERROR;
}

export async function apiFetch<T>(
  path: string,
  options?: { method?: string; body?: unknown },
): Promise<T> {
  const headers = new Headers();
  if (options?.body !== undefined)
    headers.set("content-type", "application/json");

  const token = getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method: options?.method ?? "GET",
      headers,
      body:
        options?.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(FALLBACK_ERROR, 0);
  }

  if (!response.ok)
    throw new ApiError(await errorMessage(response), response.status);
  return (await response.json()) as T;
}

export function messageFrom(error: unknown): string {
  return error instanceof ApiError ? error.message : FALLBACK_ERROR;
}
