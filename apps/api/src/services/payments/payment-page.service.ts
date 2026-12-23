import { OrderCancelReason, OrderStatus } from "@open-commerce/shared";
import type { Types } from "mongoose";
import { paymentConfig } from "../../infra/env.js";
import { createIpThrottle } from "../../internal/ip-throttle.js";
import {
  type CheckoutPageInput,
  createCheckoutPage,
} from "../../internal/mercado-pago/mercado-pago.js";
import { type Order, OrderModel } from "../../models/order.model.js";
import { failureReason, HttpError, httpError } from "../../utils/errors.js";
import { PaymentsService } from "./payments.service.js";

const TITLE_MAX_LENGTH = 250;

const countPageRequest = createIpThrottle({
  windowMs: 15 * 60_000,
  max: 20,
  message:
    "Muitas tentativas de pagamento deste endereço. Tente de novo mais tarde.",
});

export interface PaymentPageDto {
  paymentUrl: string;
}

type PayableOrder = Pick<
  Order,
  | "token"
  | "status"
  | "cancelReason"
  | "expiresAt"
  | "paymentUrl"
  | "items"
  | "deliveryCents"
  | "totalCents"
  | "customer"
> & { _id: Types.ObjectId };

const PAYABLE_FIELDS =
  "token status cancelReason expiresAt paymentUrl items deliveryCents totalCents customer";

function toPageItems(order: PayableOrder): CheckoutPageInput["items"] {
  const items = order.items.map((item) => {
    const title =
      item.variantLabel === ""
        ? item.name
        : `${item.name} (${item.variantLabel})`;
    return {
      id: item.variantId,
      // Por caractere inteiro: cortar um emoji ao meio deixaria texto inválido.
      title: Array.from(title).slice(0, TITLE_MAX_LENGTH).join(""),
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    };
  });
  if (order.deliveryCents !== null && order.deliveryCents > 0) {
    items.push({
      id: "entrega",
      title: "Entrega",
      quantity: 1,
      unitPriceCents: order.deliveryCents,
    });
  }
  const total = items.reduce(
    (sum, { quantity, unitPriceCents }) => sum + quantity * unitPriceCents,
    0,
  );
  // Cobrar outro valor faria o pagamento ser devolvido ou a loja perder.
  if (total !== order.totalCents) {
    throw httpError(500, "Os itens não somam o total do pedido.");
  }
  return items;
}

function assertPayable({
  status,
  cancelReason,
  expiresAt,
}: PayableOrder): void {
  const awaiting = status === OrderStatus.AWAITING_PAYMENT;
  const late = expiresAt === null || expiresAt.getTime() <= Date.now();
  if (
    (awaiting && late) ||
    (status === OrderStatus.CANCELED &&
      cancelReason === OrderCancelReason.PAYMENT_EXPIRED)
  ) {
    throw httpError(409, "O prazo para pagar este pedido acabou.");
  }
  if (!awaiting) {
    throw httpError(409, "Este pedido não está esperando pagamento.");
  }
}

function orderNotFound() {
  return httpError(404, "Pedido não encontrado");
}

/** null sem https: o Mercado Pago não consegue avisar a loja. */
export function toNotificationUrl(storeUrl: string): string | null {
  return new URL(storeUrl).protocol === "https:"
    ? `${storeUrl}/webhooks/mercado-pago`
    : null;
}

/** Cria a página. Se outra foi gravada antes, vale a que já está no pedido. */
async function create(order: PayableOrder): Promise<string> {
  if (paymentConfig === null || order.expiresAt === null) {
    throw httpError(409, "A loja não está recebendo pagamentos pelo site.");
  }
  const { storeUrl } = paymentConfig;
  const { url } = await createCheckoutPage(paymentConfig, {
    // Nunca o token: a referência aparece no painel e nos avisos do Mercado Pago.
    reference: String(order._id),
    items: toPageItems(order),
    payer: { name: order.customer.name, email: order.customer.email },
    returnUrl: `${storeUrl}/pedido/${order.token}`,
    notificationUrl: toNotificationUrl(storeUrl),
    expiresAt: order.expiresAt,
  });

  const saved = await OrderModel.updateOne(
    {
      _id: order._id,
      status: OrderStatus.AWAITING_PAYMENT,
      paymentUrl: null,
    },
    {
      $set: {
        paymentUrl: url,
        nextPaymentCheckAt: new Date(
          Date.now() + PaymentsService.CHECK_INTERVAL_MS,
        ),
      },
    },
  );
  if (saved.matchedCount === 1) return url;

  const current = await OrderModel.findById(order._id)
    .select(PAYABLE_FIELDS)
    .lean();
  if (!current) throw orderNotFound();
  assertPayable(current);
  if (current.paymentUrl === null) throw orderNotFound();
  return current.paymentUrl;
}

/** Devolve a página do pedido, criando quando ainda não existe. */
export async function open(token: string, ip: string): Promise<PaymentPageDto> {
  const order = await OrderModel.findOne({ token, placedAt: { $ne: null } })
    .select(PAYABLE_FIELDS)
    .lean();
  if (!order) throw orderNotFound();
  assertPayable(order);
  if (order.paymentUrl !== null) return { paymentUrl: order.paymentUrl };
  countPageRequest(ip);
  try {
    return { paymentUrl: await create(order) };
  } catch (error) {
    if (!(error instanceof HttpError) || error.statusCode < 500) throw error;
    // O motivo fala com a loja, sobre as chaves dela; quem compra não resolve.
    logFailure(order._id, error);
    throw httpError(
      502,
      "Não deu para abrir o pagamento agora. Tente de novo em instantes.",
    );
  }
}

function logFailure(orderId: Types.ObjectId, error: unknown): void {
  console.error(
    `Falha ao criar o pagamento do pedido ${orderId}: ${failureReason(error)}`,
  );
}

/**
 * Para quem acabou de fazer o pedido, que continua valendo sem a página: a
 * falha vira log e null.
 */
export async function tryCreate(
  orderId: Types.ObjectId,
): Promise<string | null> {
  try {
    const order = await OrderModel.findById(orderId)
      .select(PAYABLE_FIELDS)
      .lean();
    if (!order) return null;
    assertPayable(order);
    return order.paymentUrl ?? (await create(order));
  } catch (error) {
    logFailure(orderId, error);
    return null;
  }
}

/** O envio repetido do pedido tenta de novo, com o limite por endereço. */
export async function retryCreate(
  orderId: Types.ObjectId,
  ip: string,
): Promise<string | null> {
  try {
    countPageRequest(ip);
  } catch {
    return null;
  }
  return tryCreate(orderId);
}

export * as PaymentPageService from "./payment-page.service.js";
