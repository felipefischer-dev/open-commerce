import { ShopperError, shopperMessage } from "./shopper-error";
import type { CheckoutQuote, PostalAddress, QuoteInput } from "./types";

/** Passa do prazo do servidor da loja, que responde com um texto melhor. */
const TIMEOUT_MS = 15_000;

async function request<T>(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, TIMEOUT_MS);
  signal.addEventListener("abort", abort, { once: true });
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
    body = await response.json();
  } catch {
    throw new ShopperError(0);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
  if (!response.ok) {
    throw new ShopperError(
      response.status,
      shopperMessage(response.status, body),
    );
  }
  return body as T;
}

export function askQuote(
  input: QuoteInput,
  signal: AbortSignal,
): Promise<CheckoutQuote> {
  return request(
    "/carrinho/cotacao",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    signal,
  );
}

export function askAddress(
  postalCode: string,
  signal: AbortSignal,
): Promise<PostalAddress> {
  return request(`/cep/${postalCode}`, {}, signal);
}
