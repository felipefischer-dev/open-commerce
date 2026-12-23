import {
  OrderCancelReason,
  OrderEmailKind,
  OrderStatus,
} from "@open-commerce/shared";
import type { Types } from "mongoose";
import { type PaymentConfig, paymentConfig } from "../../infra/env.js";
import {
  findPayments,
  type GatewayPayment,
  GatewayPaymentStatus,
  isWebhookSignatureValid,
  readPayment,
  refundPayment,
} from "../../internal/mercado-pago/mercado-pago.js";
import { type Order, OrderModel } from "../../models/order.model.js";
import { failureReason, httpError } from "../../utils/errors.js";
import { OrderEmailsService } from "../orders/order-emails.service.js";
import { OrdersService } from "../orders/orders.service.js";
import type { NotificationInput } from "./payments.schema.js";

/** Folga para um pagamento feito no último minuto ser confirmado. */
export const LATE_PAYMENT_MS = 15 * 60_000;
export const CHECK_INTERVAL_MS = 5 * 60_000;
const CANCELED_CHECK_INTERVAL_MS = 60 * 60_000;
/** Até quando um pedido cancelado ainda é consultado, depois de vencer. */
const CANCELED_CHECK_LIMIT_MS = 24 * 60 * 60_000;
/** Maior que a espera de uma devolução, para não consultar no meio dela. */
const REFUND_CHECK_DELAY_MS = 60_000;
const SWEEP_LIMIT = 50;
/** Consultas ao mesmo tempo: uma a uma, o Mercado Pago lento atrasaria tudo. */
const SWEEP_PARALLEL = 5;
const MAX_DECISIONS = 5;
/** O `_id` do pedido, que vai como referência do pagamento. */
const ORDER_ID = /^[0-9a-f]{24}$/;

const placed = { placedAt: { $ne: null } };

type DecisionOrder = Pick<Order, "status" | "totalCents" | "payment"> & {
  _id: Types.ObjectId;
};

function requireConfig(): PaymentConfig {
  if (paymentConfig === null) {
    throw httpError(
      409,
      "Para devolver o dinheiro, configure o Mercado Pago no .env da API. Veja o README.",
    );
  }
  return paymentConfig;
}

/**
 * Devolve o pagamento inteiro. Se der errado, o pedido volta a ser consultado
 * logo, e quem chamou recebe o erro para também poder repetir.
 */
async function refund(orderId: string, paymentId: string): Promise<void> {
  const config = requireConfig();
  try {
    await refundPayment(config, paymentId, `refund-${paymentId}`);
  } catch (error) {
    // A resposta pode ter se perdido com a devolução já feita.
    const current = await readPayment(config, paymentId).catch(() => null);
    if (current?.status === GatewayPaymentStatus.REFUNDED) return;
    await OrderModel.updateOne(
      { _id: orderId },
      { $set: { nextPaymentCheckAt: new Date() } },
    );
    throw error;
  }
}

/**
 * Anota no pedido cancelado o pagamento que voltou, se ainda não houver outro.
 * O e-mail entra na mesma escrita, então avisos repetidos mandam um só.
 */
async function recordOnCanceled(
  orderId: Types.ObjectId,
  payment: GatewayPayment,
): Promise<void> {
  const now = new Date();
  await OrderModel.updateOne(
    {
      _id: orderId,
      status: OrderStatus.CANCELED,
      $or: [
        { payment: null },
        { "payment.id": payment.id, "payment.refundedAt": null },
      ],
    },
    {
      $set: {
        payment: {
          id: payment.id,
          method: payment.method,
          amountCents: payment.amountCents,
          paidAt: now,
          refundedAt: now,
          chargedBack: false,
        },
      },
      $push: OrderEmailsService.queued(now, OrderEmailKind.CANCELED),
    },
  );
}

/** Só anota a devolução; a situação do pedido não muda. */
export async function recordRefund(
  orderId: string,
  paymentId: string,
): Promise<void> {
  await OrderModel.updateOne(
    { _id: orderId, "payment.id": paymentId, "payment.refundedAt": null },
    { $set: { "payment.refundedAt": new Date() } },
  );
}

/** Falso quando o pedido mudou depois da leitura e é preciso decidir de novo. */
async function applyApproved(
  order: DecisionOrder,
  payment: GatewayPayment,
): Promise<boolean> {
  const orderId = String(order._id);
  const recorded = order.payment ?? null;
  const canceled = order.status === OrderStatus.CANCELED;
  if (
    recorded?.id === payment.id &&
    (!canceled || recorded.refundedAt !== null)
  ) {
    return true;
  }

  const short = payment.amountCents < order.totalCents;
  if (!canceled && !short && order.status === OrderStatus.AWAITING_PAYMENT) {
    return OrdersService.markPaid(orderId, payment);
  }
  if (short) {
    console.error(
      `Pagamento menor que o pedido ${orderId}: ${payment.amountCents} de ${order.totalCents} centavos. O dinheiro será devolvido.`,
    );
  }
  // Daqui em diante nada desfaz a decisão: o pedido cancelado não reabre, e o
  // pagamento que vale para um pedido pago não troca.
  await refund(orderId, payment.id);
  if (canceled) await recordOnCanceled(order._id, payment);
  return true;
}

async function applyRefunded(
  order: DecisionOrder,
  payment: GatewayPayment,
): Promise<boolean> {
  const orderId = String(order._id);
  const recorded = order.payment ?? null;
  if (recorded === null) {
    // A API devolveu e caiu antes de anotar.
    if (order.status === OrderStatus.CANCELED) {
      await recordOnCanceled(order._id, payment);
    }
    return true;
  }
  if (recorded.id !== payment.id) return true;

  switch (order.status) {
    case OrderStatus.PAID:
    case OrderStatus.PREPARING:
    case OrderStatus.READY: {
      const reason = OrderCancelReason.REFUNDED;
      return (
        (await OrdersService.cancelRefunded(orderId, payment.id, reason)) !==
        null
      );
    }
    default:
      await recordRefund(orderId, payment.id);
      return true;
  }
}

async function decide(
  order: DecisionOrder,
  payment: GatewayPayment,
): Promise<boolean> {
  switch (payment.status) {
    case GatewayPaymentStatus.APPROVED:
      return applyApproved(order, payment);
    case GatewayPaymentStatus.REFUNDED:
      return applyRefunded(order, payment);
    case GatewayPaymentStatus.CHARGED_BACK:
      await OrderModel.updateOne(
        { _id: order._id, "payment.id": payment.id },
        { $set: { "payment.chargedBack": true } },
      );
      return true;
    default:
      // Pendente ou recusado: um pedido pago nunca volta atrás.
      return true;
  }
}

/**
 * O único lugar que decide o que um pagamento faz com o pedido. Repetir ou
 * chamar em paralelo não muda nada duas vezes: quem decide é a escrita
 * condicional, e se ela não acha o pedido como lido, a decisão recomeça.
 */
export async function applyPayment(payment: GatewayPayment): Promise<void> {
  if (!ORDER_ID.test(payment.reference)) return;
  for (let attempt = 0; attempt < MAX_DECISIONS; attempt += 1) {
    const order = await OrderModel.findOne({
      _id: payment.reference,
      ...placed,
    })
      .select("status totalCents payment")
      .lean();
    if (!order || (await decide(order, payment))) return;
  }
  throw httpError(503, "O pedido mudou durante o pagamento. Tente de novo.");
}

export interface NotificationHeaders {
  signature: string | undefined;
  requestId: string | undefined;
}

/** O aviso só diz qual pagamento olhar; o resto dele é ignorado. */
export async function handleNotification(
  { signature, requestId }: NotificationHeaders,
  { dataId, type }: NotificationInput,
): Promise<void> {
  if (paymentConfig === null) {
    throw httpError(404, "O pagamento não está configurado");
  }
  const secret = paymentConfig.webhookSecret;
  if (!isWebhookSignatureValid({ signature, requestId, dataId, secret })) {
    throw httpError(401, "Assinatura inválida");
  }
  if (type !== "payment" || dataId === undefined) return;
  const payment = await readPayment(paymentConfig, dataId);
  if (payment) await applyPayment(payment);
}

/** Devolve o dinheiro de um pedido pago e diz qual pagamento voltou. */
export async function refundOrder(
  orderId: string,
  status: OrderStatus,
): Promise<string> {
  requireConfig();
  const order = await OrderModel.findOne({ _id: orderId, status, ...placed })
    .select("payment")
    .lean();
  if (!order) {
    throw httpError(
      409,
      "Este pedido mudou. Recarregue para ver a situação atual.",
    );
  }
  if (!order.payment) {
    throw httpError(
      409,
      "Este pedido não tem um pagamento do Mercado Pago para devolver.",
    );
  }
  // Se o processo cair depois da devolução, a varredura termina o cancelamento.
  await OrderModel.updateOne(
    { _id: orderId },
    {
      $set: {
        nextPaymentCheckAt: new Date(Date.now() + REFUND_CHECK_DELAY_MS),
      },
    },
  );
  await refund(orderId, order.payment.id);
  return order.payment.id;
}

/** Quando consultar de novo, depois de uma consulta que deu certo. */
function nextCheck(
  { status, expiresAt }: Pick<Order, "status" | "expiresAt">,
  now: Date,
): Date | null {
  const time = now.getTime();
  const expiry = expiresAt?.getTime() ?? 0;
  if (status === OrderStatus.AWAITING_PAYMENT) {
    const regular = time + CHECK_INTERVAL_MS;
    // A consulta que libera o vencimento não espera a rodada seguinte.
    const last = expiry + LATE_PAYMENT_MS;
    return new Date(time < last ? Math.min(regular, last) : regular);
  }
  if (status === OrderStatus.CANCELED) {
    const end = expiry + CANCELED_CHECK_LIMIT_MS;
    return time < end
      ? new Date(Math.min(time + CANCELED_CHECK_INTERVAL_MS, end))
      : null;
  }
  return null;
}

async function checkOrder(
  config: PaymentConfig,
  orderId: Types.ObjectId,
  dueAt: Date | null,
  now: Date,
): Promise<void> {
  const failures: unknown[] = [];
  for (const payment of await findPayments(config, String(orderId))) {
    try {
      await applyPayment(payment);
    } catch (error) {
      // Um pagamento que não deu para devolver não esconde o que vale.
      failures.push(error);
    }
  }
  if (failures.length > 0) throw failures[0];

  const order = await OrderModel.findById(orderId)
    .select("status expiresAt")
    .lean();
  if (!order) return;
  await OrderModel.updateOne(
    // Quem mudou o pedido no meio já marcou, ou dispensou, a próxima consulta.
    { _id: orderId, status: order.status, nextPaymentCheckAt: dueAt },
    {
      $set: {
        paymentCheckedAt: now,
        nextPaymentCheckAt: nextCheck(order, now),
      },
    },
  );
}

/** Procura no Mercado Pago os pagamentos cujo aviso se perdeu. */
export async function sweep(now = new Date()): Promise<void> {
  if (paymentConfig === null) return;
  const config = paymentConfig;
  const due = await OrderModel.find({
    nextPaymentCheckAt: { $lte: now },
    ...placed,
  })
    .sort({ nextPaymentCheckAt: 1 })
    .limit(SWEEP_LIMIT)
    .select("nextPaymentCheckAt")
    .lean();

  for (let start = 0; start < due.length; start += SWEEP_PARALLEL) {
    await Promise.all(
      due
        .slice(start, start + SWEEP_PARALLEL)
        .map(async ({ _id, nextPaymentCheckAt }) => {
          try {
            await checkOrder(config, _id, nextPaymentCheckAt, now);
          } catch (error) {
            console.error(
              `Falha ao consultar o pagamento do pedido ${_id}: ${failureReason(error)}`,
            );
            await OrderModel.updateOne(
              { _id },
              {
                $set: {
                  nextPaymentCheckAt: new Date(
                    now.getTime() + CHECK_INTERVAL_MS,
                  ),
                },
              },
            );
          }
        }),
    );
  }
}

export * as PaymentsService from "./payments.service.js";
