import { apiPost, requestApi } from "@/lib/api.server";
import {
  ShopperError,
  shopperMessage,
  UNCERTAIN_ORDER,
} from "@/lib/shopper-error";
import type {
  CheckoutQuote,
  Order,
  OrderInput,
  PlacedOrder,
  PostalAddress,
  QuoteInput,
} from "@/lib/types";

/** Toda página espera por esta resposta: sem ela, a loja abre sem carrinho. */
const ENABLED_TIMEOUT_MS = 2_000;
/** A API espera a transportadora por até 8 segundos. */
const QUOTE_TIMEOUT_MS = 12_000;
/** A API espera a transportadora (8 s) e depois a página do Mercado Pago (10 s). */
const PLACE_TIMEOUT_MS = 25_000;
/** Só a página do Mercado Pago. */
const PAYMENT_TIMEOUT_MS = 14_000;

/**
 * O cabeçalho segue como chegou: o nginx põe o endereço de verdade no fim, e é
 * esse que a API usa nos limites. Montar outro aqui abriria caminho para burlar.
 */
function shopperHeaders(request: Request): HeadersInit {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded === null ? {} : { "x-forwarded-for": forwarded };
}

/** `fallback`: o que dizer quando a API não explicou o que houve. */
async function read<T>(
  pending: Promise<Response>,
  fallback?: string,
): Promise<T> {
  let response: Response;
  let body: unknown;
  try {
    response = await pending;
    body = await response.json();
  } catch {
    // Rede, demora ou resposta que não é da API.
    throw new ShopperError(502, fallback);
  }
  if (!response.ok) {
    throw new ShopperError(
      response.status,
      shopperMessage(response.status, body) ?? fallback,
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

export async function place(
  request: Request,
  input: OrderInput,
): Promise<PlacedOrder> {
  const headers = shopperHeaders(request);
  return read(
    apiPost("/checkout/orders", input, {
      headers,
      timeoutMs: PLACE_TIMEOUT_MS,
    }),
    UNCERTAIN_ORDER,
  );
}

export async function readOrder(
  request: Request,
  token: string,
): Promise<Order> {
  return read(
    requestApi(`/checkout/orders/${token}`, undefined, {
      headers: shopperHeaders(request),
    }),
  );
}

export async function openPayment(
  request: Request,
  token: string,
): Promise<{ paymentUrl: string }> {
  return read(
    apiPost(
      `/checkout/orders/${token}/payment`,
      {},
      { headers: shopperHeaders(request), timeoutMs: PAYMENT_TIMEOUT_MS },
    ),
  );
}

export * as CheckoutRequests from "./checkout.requests.server";
