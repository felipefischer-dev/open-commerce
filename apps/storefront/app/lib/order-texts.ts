import {
  DeliveryMethod,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import { deliveryDeadline } from "./delivery-texts";
import { isConfirmationOver } from "./order-polling";
import type { Order } from "./types";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** "23/12/2026, 14:05", no horário de Brasília. */
export function formatMoment(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** Espera o pagamento, e ainda dá tempo. */
export function isPayable(
  { status, expiresAt }: Pick<Order, "status" | "expiresAt">,
  now: number,
): boolean {
  return (
    status === OrderStatus.AWAITING_PAYMENT &&
    expiresAt !== null &&
    now < Date.parse(expiresAt)
  );
}

export function isArranged({ delivery }: Pick<Order, "delivery">): boolean {
  return delivery.method === DeliveryMethod.COURIER_ARRANGED;
}

/** Hora de combinar a entrega: já pago e ainda na loja. */
export function shouldArrange(order: Pick<Order, "delivery" | "status">) {
  return (
    isArranged(order) &&
    (order.status === OrderStatus.PAID ||
      order.status === OrderStatus.PREPARING ||
      order.status === OrderStatus.READY)
  );
}

export interface OrderText {
  title: string;
  /** O que acontece agora, uma frase por parágrafo. */
  lines: string[];
}

function deadline({ delivery, productionDays }: Order): string {
  return deliveryDeadline(delivery, productionDays);
}

function shipped({ delivery, trackingCode }: Order): string[] {
  switch (delivery.method) {
    case DeliveryMethod.CARRIER:
      return [
        `O pedido foi enviado por ${delivery.name}.`,
        ...(trackingCode === ""
          ? ["A loja ainda não informou o código de rastreio."]
          : []),
      ];
    case DeliveryMethod.COURIER:
      return ["O motoboy da loja está com o pedido."];
    case DeliveryMethod.COURIER_ARRANGED:
      return ["O pedido saiu para a entrega que você combinou com a loja."];
    case DeliveryMethod.PICKUP:
      return ["O pedido saiu da loja."];
  }
}

function canceled({ cancelReason }: Order): string {
  switch (cancelReason) {
    case OrderCancelReason.PAYMENT_EXPIRED:
      return "O prazo para pagar acabou. Se ainda quiser os produtos, faça um novo pedido.";
    case OrderCancelReason.REFUNDED:
      return "O pagamento foi devolvido e o pedido foi cancelado.";
    case OrderCancelReason.STORE:
      return "A loja cancelou o pedido.";
    case null:
      return "O pedido não vai ser entregue.";
  }
}

function describe(order: Order, now: number): OrderText {
  const { delivery, expiresAt, status } = order;
  const pickup = delivery.method === DeliveryMethod.PICKUP;
  switch (status) {
    case OrderStatus.AWAITING_PAYMENT:
      return isPayable(order, now) && expiresAt !== null
        ? {
            title: "Aguardando o pagamento",
            lines: [
              `Os itens ficam reservados até ${formatMoment(expiresAt)}, no horário de Brasília. Pague até lá para confirmar.`,
              deadline(order),
            ],
          }
        : {
            title: "O prazo para pagar acabou",
            lines: [
              expiresAt !== null && isConfirmationOver(expiresAt, now)
                ? "Não pague mais este pedido. Se você pagou, fale com a loja: a confirmação não chegou."
                : "Não pague mais este pedido. Se você pagou antes do fim do prazo, a confirmação pode levar alguns minutos.",
              "Se não pagou, ele vai ser cancelado, e você pode fazer outro.",
            ],
          };
    case OrderStatus.PAID:
      return {
        title: "Pagamento confirmado",
        lines: [
          isArranged(order)
            ? "Agora combine a entrega com a loja."
            : "A loja já pode preparar o pedido.",
          deadline(order),
        ],
      };
    case OrderStatus.PREPARING:
      return {
        title: "Em preparo",
        lines: ["A loja está preparando o pedido.", deadline(order)],
      };
    case OrderStatus.READY:
      return pickup
        ? {
            title: "Pronto para retirada",
            lines: ["Já pode vir buscar. Leve o número do pedido."],
          }
        : {
            title: "Pronto para a entrega",
            lines: ["O pedido está pronto e vai sair para a entrega."],
          };
    case OrderStatus.SHIPPED:
      return { title: "Enviado", lines: shipped(order) };
    case OrderStatus.DELIVERED:
      return {
        title: pickup ? "Retirado" : "Entregue",
        lines: [
          pickup
            ? "Você já retirou o pedido na loja."
            : "O pedido já foi entregue.",
        ],
      };
    case OrderStatus.CANCELED:
      return { title: "Cancelado", lines: [canceled(order)] };
  }
}

const REFUNDED =
  "O dinheiro foi devolvido pelo Mercado Pago, para o mesmo meio que você usou para pagar. O prazo para chegar depende desse meio.";

/** O que dizer em cada situação. A devolução é dita sempre que existe. */
export function orderText(order: Order, now: number): OrderText {
  const { title, lines } = describe(order, now);
  return { title, lines: order.refunded ? [...lines, REFUNDED] : lines };
}

const RETURN_PARAMS = [
  "collection_id",
  "collection_status",
  "payment_id",
  "status",
  "external_reference",
  "preference_id",
  "merchant_order_id",
];

/**
 * A pessoa voltou do Mercado Pago. Só isso: o que o endereço diz sobre o
 * pagamento pode ser forjado, e a situação vem sempre da API.
 */
export function cameFromPayment(search: string): boolean {
  const params = new URLSearchParams(search);
  return RETURN_PARAMS.some((name) => params.has(name));
}
