const TIMEOUT_MS = 10_000;

function apiUrl(): string {
  return process.env.API_URL || "http://localhost:3333";
}

/** Pedido à API pela rede interna: o navegador só fala com a loja. */
export function requestApi(
  path: string,
  timeoutMs = TIMEOUT_MS,
): Promise<Response> {
  return fetch(`${apiUrl()}${path}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export function notFound(): Response {
  return new Response(null, { status: 404 });
}

/** Endereço que a API recusa (400) ou não conhece (404) vira página 404. */
export async function apiGet<T>(path: string, timeoutMs?: number): Promise<T> {
  const response = await requestApi(path, timeoutMs);
  if (response.status === 404 || response.status === 400) throw notFound();
  if (!response.ok) {
    throw new Error(`A API respondeu ${response.status} em ${path}`);
  }
  return (await response.json()) as T;
}
