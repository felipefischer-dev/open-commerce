import { endsSession, expireSession, getToken } from "@/lib/session";

const rawApiUrl = import.meta.env.VITE_API_URL;
const apiUrl =
  rawApiUrl && rawApiUrl.length > 0 ? rawApiUrl : "http://localhost:3333";

const FALLBACK_ERROR = "Não foi possível falar com a API. Tente de novo.";
const SESSION_ERROR = "Sua sessão terminou. Entre e tente de novo.";

export class ApiError extends Error {
  public readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Endereço completo de um arquivo servido pela API, como "/media/foto.webp". */
export function mediaUrl(path: string): string {
  return `${apiUrl}${path}`;
}

function encodeBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined;
  return body instanceof FormData ? body : JSON.stringify(body);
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
  options?: {
    method?: string;
    body?: unknown;
    /** Sem o token da sessão: um 401 aqui não diz nada sobre ela. */
    anonymous?: boolean;
  },
): Promise<T> {
  const headers = new Headers();
  // Em FormData, quem define o content-type (com o boundary) é o navegador.
  if (options?.body !== undefined && !(options.body instanceof FormData))
    headers.set("content-type", "application/json");

  const anonymous = options?.anonymous ?? false;
  const token = anonymous ? null : getToken();
  if (token) headers.set("authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${apiUrl}${path}`, {
      method: options?.method ?? "GET",
      headers,
      body: encodeBody(options?.body),
    });
  } catch {
    throw new ApiError(FALLBACK_ERROR, 0);
  }

  const { status } = response;
  if (
    endsSession({
      status,
      anonymous,
      sentToken: token,
      currentToken: getToken(),
    })
  ) {
    expireSession();
    throw new ApiError(SESSION_ERROR, status);
  }
  if (!response.ok)
    throw new ApiError(await errorMessage(response), response.status);
  return (await response.json()) as T;
}

export function messageFrom(error: unknown): string {
  return error instanceof ApiError ? error.message : FALLBACK_ERROR;
}
