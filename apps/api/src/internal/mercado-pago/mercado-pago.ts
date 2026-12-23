import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { type HttpError, httpError } from "../../utils/errors.js";

export interface MercadoPagoConfig {
  accessToken: string;
  /** Só os testes trocam. */
  baseUrl?: string;
}

/** Situações do Mercado Pago, só as que mudam o pedido. */
export enum GatewayPaymentStatus {
  PENDING = "pending",
  APPROVED = "approved",
  REJECTED = "rejected",
  REFUNDED = "refunded",
  CHARGED_BACK = "charged_back",
}

export interface GatewayPayment {
  id: string;
  /** Vazia quando o pagamento da conta não nasceu de um pedido da loja. */
  reference: string;
  status: GatewayPaymentStatus;
  amountCents: number;
  refundedCents: number;
  /** "pix", "credit_card"…; como veio. */
  method: string;
}

export interface CheckoutPageInput {
  reference: string;
  items: {
    id: string;
    title: string;
    quantity: number;
    unitPriceCents: number;
  }[];
  payer: { name: string; email: string };
  /** O mesmo endereço para aprovado, pendente e recusado. */
  returnUrl: string;
  /** null quando a loja não tem https: o Mercado Pago não aceita o aviso. */
  notificationUrl: string | null;
  expiresAt: Date;
}

const BASE_URL = "https://api.mercadopago.com";
const TIMEOUT_MS = 10_000;
const CURRENCY = "BRL";
const SEARCH_LIMIT = 100;

const REFERENCE = /^[A-Za-z0-9_-]{1,64}$/;
const PAYMENT_ID = /^\d+$/;
const SHA256_HEX = /^[0-9a-f]{64}$/i;

/** Boleto e pagamento em caixa levam dias e passariam da reserva do estoque. */
const EXCLUDED_PAYMENT_TYPES = [{ id: "ticket" }, { id: "atm" }];

const idSchema = z.union([z.string().min(1), z.int()]).transform(String);

const checkoutPageSchema = z.object({
  id: idSchema,
  init_point: z.url({ protocol: /^https$/ }),
});

const paymentSchema = z
  .object({
    id: idSchema,
    external_reference: z.string().nullish(),
    status: z.string(),
    transaction_amount: z.number().nonnegative(),
    transaction_amount_refunded: z.number().nonnegative().nullish(),
    payment_type_id: z.string().nullish(),
    payment_method_id: z.string().nullish(),
    currency_id: z.literal(CURRENCY),
  })
  .transform(
    (payment): GatewayPayment => ({
      id: payment.id,
      reference: payment.external_reference ?? "",
      status: toStatus(payment.status),
      amountCents: toCents(payment.transaction_amount),
      refundedCents: toCents(payment.transaction_amount_refunded ?? 0),
      method: toMethod(payment.payment_type_id, payment.payment_method_id),
    }),
  );

const paymentSearchSchema = z.object({
  results: z.array(paymentSchema),
  paging: z.object({ total: z.number().nullish() }).nullish(),
});

const refundSchema = z.object({ id: idSchema, status: z.string().nullish() });

function toStatus(status: string): GatewayPaymentStatus {
  switch (status) {
    case "approved":
      return GatewayPaymentStatus.APPROVED;
    case "refunded":
      return GatewayPaymentStatus.REFUNDED;
    case "charged_back":
      return GatewayPaymentStatus.CHARGED_BACK;
    case "rejected":
    case "cancelled":
      return GatewayPaymentStatus.REJECTED;
    default:
      // Inclui situação desconhecida: nunca aprovar o que não foi entendido.
      return GatewayPaymentStatus.PENDING;
  }
}

/** O tipo do Pix é "bank_transfer"; só o meio de pagamento diz "pix". */
function toMethod(
  type: string | null | undefined,
  method: string | null | undefined,
): string {
  if (method === "pix") return method;
  return type ?? method ?? "";
}

function toCents(value: number): number {
  return Math.round(value * 100);
}

/** O Mercado Pago pede o fuso como "+00:00", e não como "Z". */
function toIsoWithOffset(date: Date): string {
  return date.toISOString().replace("Z", "+00:00");
}

/**
 * Copia só o nome e o código. O erro original pode carregar a resposta: o de
 * HTTP malformado, por exemplo, guarda o corpo recebido em `data`.
 */
function safeCause(error: unknown): Error {
  const safe = new Error();
  if (!(error instanceof Error)) return safe;
  safe.name = error.name;
  if ("code" in error && error.code !== undefined)
    Object.assign(safe, { code: error.code });
  if (error.cause instanceof Error) safe.cause = safeCause(error.cause);
  return safe;
}

function unavailable(cause?: unknown): HttpError {
  const error = httpError(
    502,
    "O Mercado Pago não respondeu. Tente de novo em instantes.",
  );
  if (cause !== undefined) error.cause = safeCause(cause);
  return error;
}

function keysRefused(): HttpError {
  return httpError(
    502,
    "O Mercado Pago recusou as chaves da loja. Confira o Access Token.",
  );
}

function requestRefused(): HttpError {
  return httpError(502, "O Mercado Pago recusou o pedido de pagamento.");
}

interface ApiRequest {
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  idempotencyKey?: string;
}

function buildHeaders(config: MercadoPagoConfig, request: ApiRequest): Headers {
  const headers = new Headers({ Accept: "application/json" });
  try {
    headers.set("Authorization", `Bearer ${config.accessToken}`);
  } catch {
    // Token com quebra de linha: o erro original repete o token na mensagem.
    throw keysRefused();
  }
  if (request.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (request.idempotencyKey !== undefined) {
    headers.set("X-Idempotency-Key", request.idempotencyKey);
  }
  return headers;
}

async function send(
  config: MercadoPagoConfig,
  request: ApiRequest,
): Promise<{ status: number; text: string }> {
  const headers = buildHeaders(config, request);
  try {
    const response = await fetch(
      `${config.baseUrl ?? BASE_URL}${request.path}`,
      {
        method: request.method,
        headers,
        body:
          request.body === undefined ? undefined : JSON.stringify(request.body),
        // Um redirecionamento levaria os dados do comprador a outro endereço.
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    return { status: response.status, text: await response.text() };
  } catch (error) {
    throw unavailable(error);
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw unavailable();
  }
}

function readBody<T>(
  response: { status: number; text: string },
  schema: z.ZodType<T>,
): T {
  const { status, text } = response;
  if (status === 401 || status === 403) throw keysRefused();
  if (status >= 400 && status < 500) throw requestRefused();
  if (status < 200 || status >= 300) throw unavailable();

  const parsed = schema.safeParse(parseJson(text));
  if (!parsed.success) throw unavailable(parsed.error);
  return parsed.data;
}

/** Cria a página de pagamento de um pedido e devolve o endereço dela. */
export async function createCheckoutPage(
  config: MercadoPagoConfig,
  input: CheckoutPageInput,
): Promise<{ id: string; url: string }> {
  // Fora do formato, o pagamento não seria encontrado depois pelo pedido.
  if (!REFERENCE.test(input.reference)) throw requestRefused();

  const response = await send(config, {
    method: "POST",
    path: "/checkout/preferences",
    body: {
      items: input.items.map((item) => ({
        id: item.id,
        title: item.title,
        quantity: item.quantity,
        unit_price: item.unitPriceCents / 100,
        currency_id: CURRENCY,
      })),
      payer: { name: input.payer.name, email: input.payer.email },
      external_reference: input.reference,
      back_urls: {
        success: input.returnUrl,
        pending: input.returnUrl,
        failure: input.returnUrl,
      },
      // A volta automática também exige https.
      ...(input.notificationUrl === null
        ? {}
        : {
            auto_return: "approved",
            notification_url: input.notificationUrl,
          }),
      payment_methods: { excluded_payment_types: EXCLUDED_PAYMENT_TYPES },
      expires: true,
      expiration_date_from: toIsoWithOffset(new Date()),
      expiration_date_to: toIsoWithOffset(input.expiresAt),
    },
  });
  const page = readBody(response, checkoutPageSchema);
  return { id: page.id, url: page.init_point };
}

/** Lê um pagamento. `null` quando ele não existe. */
export async function readPayment(
  config: MercadoPagoConfig,
  id: string,
): Promise<GatewayPayment | null> {
  // O id chega pelo webhook: fora do formato, nem vira endereço.
  if (!PAYMENT_ID.test(id)) return null;

  const response = await send(config, {
    method: "GET",
    path: `/v1/payments/${id}`,
  });
  if (response.status === 404) return null;
  return readBody(response, paymentSchema);
}

/** Pagamentos de um pedido, em qualquer situação. */
export async function findPayments(
  config: MercadoPagoConfig,
  reference: string,
): Promise<GatewayPayment[]> {
  if (!REFERENCE.test(reference)) return [];

  const query = new URLSearchParams({
    external_reference: reference,
    limit: String(SEARCH_LIMIT),
  });
  const response = await send(config, {
    method: "GET",
    path: `/v1/payments/search?${query}`,
  });
  const { results, paging } = readBody(response, paymentSearchSchema);
  // Melhor falhar do que dar por não pago um pedido com o pagamento em outra página.
  if ((paging?.total ?? 0) > results.length) throw unavailable();
  // Um filtro ignorado do outro lado não pode dar a um pedido o pagamento de outro.
  return results.filter((payment) => payment.reference === reference);
}

/** Devolve o valor inteiro. A mesma chave repetida não devolve duas vezes. */
export async function refundPayment(
  config: MercadoPagoConfig,
  paymentId: string,
  idempotencyKey: string,
): Promise<void> {
  if (!PAYMENT_ID.test(paymentId)) throw requestRefused();

  const response = await send(config, {
    method: "POST",
    path: `/v1/payments/${paymentId}/refunds`,
    body: {},
    idempotencyKey,
  });
  const refund = readBody(response, refundSchema);
  if (refund.status === "rejected" || refund.status === "cancelled") {
    throw requestRefused();
  }
}

function parseSignature(header: string): { ts: string; hash: string } | null {
  const parts = new Map(
    header.split(",").map((part): [string, string] => {
      const [key = "", ...value] = part.split("=");
      return [key.trim().toLowerCase(), value.join("=").trim()];
    }),
  );
  const ts = parts.get("ts") ?? "";
  const hash = parts.get("v1") ?? "";
  if (!/^\d+$/.test(ts) || !SHA256_HEX.test(hash)) return null;
  return { ts, hash };
}

/**
 * Confere se o aviso veio mesmo do Mercado Pago. A idade do `ts` não conta:
 * o mesmo aviso é reenviado por muito tempo, e tratá-lo de novo não muda nada.
 */
export function isWebhookSignatureValid(input: {
  signature: string | undefined;
  requestId: string | undefined;
  dataId: string | undefined;
  secret: string;
}): boolean {
  // Com segredo vazio qualquer um conseguiria assinar.
  if (!input.signature || !input.secret) return false;
  const signature = parseSignature(input.signature);
  if (!signature) return false;

  const dataId = input.dataId?.trim().toLowerCase();
  const requestId = input.requestId?.trim();
  // O ";" separa os campos: dentro de um deles, passaria um campo por outro.
  if (dataId?.includes(";") || requestId?.includes(";")) return false;
  const manifest = [
    dataId ? `id:${dataId};` : "",
    requestId ? `request-id:${requestId};` : "",
    `ts:${signature.ts};`,
  ].join("");

  const expected = createHmac("sha256", input.secret).update(manifest).digest();
  return timingSafeEqual(expected, Buffer.from(signature.hash, "hex"));
}
