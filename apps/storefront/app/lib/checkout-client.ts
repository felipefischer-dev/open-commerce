import { ShopperError, shopperMessage, UNCERTAIN_ORDER } from "./shopper-error";
import type {
  CheckoutQuote,
  OrderInput,
  OrderReading,
  PlacedOrder,
  PostalAddress,
  QuoteInput,
} from "./types";

/** Passam do prazo do servidor da loja, que responde com um texto melhor. */
const TIMEOUT_MS = 15_000;
const PLACE_TIMEOUT_MS = 30_000;
const PAYMENT_TIMEOUT_MS = 18_000;

interface Options {
  timeoutMs?: number;
  /** O que dizer quando ninguém explicou o que houve. */
  fallback?: string;
}

async function request<T>(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
  { timeoutMs = TIMEOUT_MS, fallback }: Options = {},
): Promise<T> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, timeoutMs);
  signal.addEventListener("abort", abort, { once: true });
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(url, { ...init, signal: controller.signal });
    body = await response.json();
  } catch {
    throw new ShopperError(0, fallback);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
  if (!response.ok) {
    throw new ShopperError(
      response.status,
      shopperMessage(response.status, body) ?? fallback,
    );
  }
  return body as T;
}

function post(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

export function askQuote(
  input: QuoteInput,
  signal: AbortSignal,
): Promise<CheckoutQuote> {
  return request("/carrinho/cotacao", post(input), signal);
}

export function askAddress(
  postalCode: string,
  signal: AbortSignal,
): Promise<PostalAddress> {
  return request(`/cep/${postalCode}`, {}, signal);
}

export function sendOrder(
  input: OrderInput,
  signal: AbortSignal,
): Promise<PlacedOrder> {
  return request("/finalizar/pedido", post(input), signal, {
    timeoutMs: PLACE_TIMEOUT_MS,
    fallback: UNCERTAIN_ORDER,
  });
}

export function askPayment(
  token: string,
  signal: AbortSignal,
): Promise<{ paymentUrl: string }> {
  return request(`/pedido/${token}/pagamento`, post({}), signal, {
    timeoutMs: PAYMENT_TIMEOUT_MS,
  });
}

export function askOrder(
  token: string,
  signal: AbortSignal,
): Promise<OrderReading> {
  return request(`/pedido/${token}/situacao`, {}, signal);
}
