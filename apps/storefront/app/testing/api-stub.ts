import { mock } from "node:test";

/** Troca a API por uma resposta fixa. Devolve os endereços pedidos. */
export function stubApi(respond: () => Response): string[] {
  const urls: string[] = [];
  mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    urls.push(input instanceof Request ? input.url : String(input));
    return respond();
  });
  return urls;
}

/** Para o `assert.rejects`: o loader respondeu 404. */
export function isNotFound(error: unknown): boolean {
  return error instanceof Response && error.status === 404;
}
