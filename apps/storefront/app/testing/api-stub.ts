import { mock } from "node:test";

type Respond = (
  url: string,
  signal: AbortSignal | null | undefined,
  init: RequestInit | undefined,
) => Response | Promise<Response>;

/** Troca a API por uma resposta fixa. Devolve os endereços pedidos. */
export function stubApi(respond: Respond): string[] {
  const urls: string[] = [];
  mock.method(
    globalThis,
    "fetch",
    async (input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      urls.push(url);
      return respond(url, init?.signal, init);
    },
  );
  return urls;
}

/** Para o `assert.rejects`: o loader respondeu 404. */
export function isNotFound(error: unknown): boolean {
  return error instanceof Response && error.status === 404;
}
