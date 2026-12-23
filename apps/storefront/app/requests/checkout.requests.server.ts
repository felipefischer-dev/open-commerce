import { apiPost, requestApi } from "@/lib/api.server";
import { ShopperError, shopperMessage } from "@/lib/shopper-error";
import type { CheckoutQuote, PostalAddress, QuoteInput } from "@/lib/types";

/** Toda página espera por esta resposta: sem ela, a loja abre sem carrinho. */
const ENABLED_TIMEOUT_MS = 2_000;
/** A API espera a transportadora por até 8 segundos. */
const QUOTE_TIMEOUT_MS = 12_000;

/**
 * O cabeçalho segue como chegou: o nginx põe o endereço de verdade no fim, e é
 * esse que a API usa nos limites. Montar outro aqui abriria caminho para burlar.
 */
function shopperHeaders(request: Request): HeadersInit {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded === null ? {} : { "x-forwarded-for": forwarded };
}

async function read<T>(pending: Promise<Response>): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    response = await pending;
    body = await response.json();
  } catch {
    // Rede, demora ou resposta que não é da API.
    throw new ShopperError(502);
  }
  if (!response.ok) {
    throw new ShopperError(
      response.status,
      shopperMessage(response.status, body),
    );
  }
  return body as T;
}

export async function quote(
  request: Request,
  input: QuoteInput,
  timeoutMs = QUOTE_TIMEOUT_MS,
): Promise<CheckoutQuote> {
  const headers = shopperHeaders(request);
  return read(apiPost("/checkout/quote", input, { headers, timeoutMs }));
}

/** A última resposta que este processo recebeu. */
let lastEnabled = false;

/**
 * A loja fecha pedidos pelo site? Uma falha nunca derruba a página, nem some com
 * o carrinho de uma loja que estava vendendo.
 */
export async function isEnabled(request: Request): Promise<boolean> {
  try {
    const empty = { items: [], destination: null };
    const { enabled } = await quote(request, empty, ENABLED_TIMEOUT_MS);
    lastEnabled = enabled === true;
  } catch (error) {
    console.error("Não deu para saber se a loja fecha pedidos.", error);
  }
  return lastEnabled;
}

export async function findAddress(
  request: Request,
  postalCode: string,
): Promise<PostalAddress> {
  return read(
    requestApi(`/checkout/address/${postalCode}`, undefined, {
      headers: shopperHeaders(request),
    }),
  );
}

export * as CheckoutRequests from "./checkout.requests.server";
