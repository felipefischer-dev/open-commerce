import type { MiddlewareFunction } from "react-router";

const HEADERS = {
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex",
};

/**
 * O endereço do pedido é a chave dele. Vai em um middleware, e não em `headers`,
 * para valer também na página de erro e na navegação sem recarregar.
 */
export const keepPrivate: MiddlewareFunction<Response> = async (_, next) => {
  const response = await next();
  for (const [name, value] of Object.entries(HEADERS)) {
    response.headers.set(name, value);
  }
  return response;
};
