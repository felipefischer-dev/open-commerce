import {
  DeliveryMethod,
  formatCents,
  formatPostalCode,
  nextOrderStatus,
  ORDER_STATUS_LABELS,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import type { Order, OrderAddress, OrderPayment } from "@/lib/types";

/** Espelha `apps/api/src/services/orders/orders.schema.ts`. */
export const TRACKING_CODE_MAX_LENGTH = 60;

export interface NextStep {
  to: OrderStatus;
  /** O texto do botão. */
  label: string;
  /** Pergunta antes: não dá para desfazer. */
  confirm: boolean;
}

const STEP_LABELS: Partial<Record<OrderStatus, string>> = {
  [OrderStatus.PREPARING]: "Começar a preparar",
  [OrderStatus.READY]: "Marcar como pronto para retirada",
  [OrderStatus.SHIPPED]: "Marcar como enviado",
  [OrderStatus.DELIVERED]: "Marcar como entregue",
};

export function nextStep(
  status: OrderStatus,
  method: DeliveryMethod,
): NextStep | null {
  const to = nextOrderStatus(status, method);
  const label = to === null ? undefined : STEP_LABELS[to];
  if (to === null || label === undefined) return null;
  return { to, label, confirm: to === OrderStatus.DELIVERED };
}

/** O título e a explicação do bloco "o que fazer agora". */
export function guidance({
  status,
  cancelReason,
  delivery,
  payment,
}: Pick<Order, "status" | "cancelReason" | "delivery" | "payment">): {
  title: string;
  text: string;
} {
  if (status === OrderStatus.CANCELED) {
    return {
      title: "Pedido cancelado",
      text: cancelText(cancelReason, payment),
    };
  }
  const guide = statusGuidance(status, delivery.method);
  // Devolvido depois de sair da loja: a situação do pedido não muda.
  if (payment?.refundedAt) {
    const refund = `A devolução de ${formatCents(payment.amountCents)} foi enviada pelo Mercado Pago.`;
    return { ...guide, text: `${guide.text} ${refund}` };
  }
  if (payment?.chargedBack && canRefund(status)) {
    return {
      title: "Confira a contestação antes de continuar",
      text: "Seguir com o pedido ou cancelar é decisão sua.",
    };
  }
  return guide;
}

function statusGuidance(
  status: Exclude<OrderStatus, OrderStatus.CANCELED>,
  method: DeliveryMethod,
): { title: string; text: string } {
  const pickup = method === DeliveryMethod.PICKUP;
  switch (status) {
    case OrderStatus.AWAITING_PAYMENT:
      return {
        title: "Espere o pagamento",
        text: "Ainda não prepare nada. As unidades ficam reservadas enquanto isso.",
      };
    case OrderStatus.PAID:
      return {
        title: "Prepare o pedido",
        text: "O pagamento foi confirmado. Quem comprou vê cada mudança na página do pedido.",
      };
    case OrderStatus.PREPARING:
      return pickup
        ? {
            title: "Separe para a retirada",
            text: "Marque como pronto quando a pessoa já puder buscar.",
          }
        : {
            title: "Envie o pedido",
            text: "Marque como enviado quando o pacote sair da loja.",
          };
    case OrderStatus.READY:
      return {
        title: "Entregue a quem vier buscar",
        text: "Marque como entregue depois da retirada.",
      };
    case OrderStatus.SHIPPED:
      return {
        title: "Acompanhe a entrega",
        text: "Marque como entregue quando o pedido chegar.",
      };
    case OrderStatus.DELIVERED:
      return {
        title: "Pedido entregue",
        text: "Não falta nada neste pedido.",
      };
  }
}

function cancelText(
  reason: OrderCancelReason | null,
  payment: OrderPayment | null,
): string {
  const refunded = payment?.refundedAt
    ? formatCents(payment.amountCents)
    : null;
  switch (reason) {
    case OrderCancelReason.PAYMENT_EXPIRED:
      return refunded === null
        ? "O pagamento não chegou no prazo, e o pedido foi cancelado sozinho. As unidades reservadas voltaram ao estoque."
        : `O pagamento chegou depois do prazo, com o pedido já cancelado. A devolução de ${refunded} foi enviada pelo Mercado Pago, e as unidades reservadas voltaram ao estoque.`;
    case OrderCancelReason.REFUNDED:
      return "O dinheiro foi devolvido pelo Mercado Pago, e por isso o pedido foi cancelado. As unidades voltaram ao estoque.";
    case OrderCancelReason.STORE:
      if (payment === null) {
        return "A loja cancelou antes do pagamento. As unidades reservadas voltaram ao estoque.";
      }
      if (refunded !== null) {
        return `A loja cancelou, e a devolução de ${refunded} foi enviada pelo Mercado Pago. As unidades voltaram ao estoque.`;
      }
      return payment.chargedBack
        ? "A loja cancelou depois de quem comprou contestar a cobrança. O painel não devolveu nada, e as unidades voltaram ao estoque."
        : "A loja cancelou depois do pagamento, e a devolução não aparece aqui. Confira no Mercado Pago. As unidades voltaram ao estoque.";
    default:
      return "O motivo não foi registrado.";
  }
}

const CANCELABLE_PAID: readonly OrderStatus[] = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
];

/** Já pago e ainda na loja: cancelar devolve o dinheiro antes. */
export function canRefund(status: OrderStatus): boolean {
  return CANCELABLE_PAID.includes(status);
}

/**
 * O que a pergunta avisa antes de cancelar um pedido pago. `email` é
 * `undefined` quando não dá para saber se os e-mails estão configurados.
 */
export function refundWarnings(
  { totalCents, payment }: Pick<Order, "totalCents" | "payment">,
  email: boolean | undefined,
): string[] {
  const amount = formatCents(payment?.amountCents ?? totalCents);
  return [
    payment?.chargedBack
      ? `Quem comprou contestou a cobrança de ${amount}. Se o Mercado Pago já tiver tirado o dinheiro da loja, o pedido é cancelado sem outra devolução.`
      : `Os ${amount} voltam inteiros pelo Mercado Pago, para o mesmo meio usado no pagamento.`,
    "As unidades voltam ao estoque.",
    ...(email === undefined
      ? []
      : [
          email
            ? "Quem comprou recebe um e-mail avisando."
            : "Os e-mails não estão configurados, então avise quem comprou.",
        ]),
    "Isso não pode ser desfeito.",
  ];
}

/**
 * O aviso depois de cancelar conta o que aconteceu com o dinheiro. "Enviada", e
 * não "devolvido": o Mercado Pago pode aceitar a devolução e concluir depois.
 */
export function doneNotice({
  status,
  payment,
}: Pick<Order, "status" | "payment">): string {
  if (status !== OrderStatus.CANCELED) {
    return `Situação alterada para: ${ORDER_STATUS_LABELS[status]}.`;
  }
  if (payment?.refundedAt) {
    return `Pedido cancelado e devolução de ${formatCents(payment.amountCents)} enviada pelo Mercado Pago.`;
  }
  return payment?.chargedBack
    ? "Pedido cancelado. Nada foi devolvido pelo painel, porque quem comprou já tinha contestado a cobrança."
    : "Pedido cancelado.";
}

export const CHANGED_ELSEWHERE =
  "Este pedido mudou em outro lugar. A tela já mostra a situação atual.";

interface AskedChange {
  from: OrderStatus;
  to: OrderStatus;
}

interface Failure {
  /** 0 quando não houve resposta. */
  status: number;
  message: string;
}

/**
 * A mensagem da API. Ao cancelar um pedido pago, a mesma falha pode ser uma
 * recusa ou uma resposta perdida com a devolução já feita.
 */
export function failureText(
  { from, to }: AskedChange,
  { status, message }: Failure,
): string {
  const refunding = to === OrderStatus.CANCELED && canRefund(from);
  const unsure = status === 0 || status >= 500;
  return refunding && unsure
    ? `${message} A devolução pode ter sido feita. Confira no Mercado Pago antes de enviar o pedido.`
    : message;
}

/**
 * O que dizer quando a API recusou ou a resposta se perdeu, já com o pedido
 * lido de novo. A mudança pedida pode ter acontecido mesmo com a falha.
 */
export function failureResult(
  asked: AskedChange,
  failure: Failure,
  current: Pick<Order, "status" | "payment">,
): { notice: string } | { error: string } {
  if (current.status === asked.from) {
    return { error: failureText(asked, failure) };
  }
  if (failure.status !== 409 && current.status === asked.to) {
    return { notice: doneNotice(current) };
  }
  // O dinheiro saiu, mas o pedido foi enviado no meio do cancelamento.
  const left = current.status !== OrderStatus.CANCELED;
  if (asked.to === OrderStatus.CANCELED && left) {
    if (current.payment?.refundedAt) {
      return {
        error:
          "A devolução foi enviada pelo Mercado Pago, mas o pedido já tinha saído da loja e não foi cancelado.",
      };
    }
    if (current.payment?.chargedBack) {
      return {
        error:
          "O pedido já tinha saído da loja e não foi cancelado. Quem comprou contestou a cobrança no cartão.",
      };
    }
  }
  return { error: CHANGED_ELSEWHERE };
}

/** Contestação no cartão: o que conferir depende de onde o pedido está. */
export function chargebackText(status: OrderStatus): string {
  switch (status) {
    case OrderStatus.SHIPPED:
      return "O pedido já saiu da loja. Veja a contestação no Mercado Pago e guarde o comprovante de envio.";
    case OrderStatus.DELIVERED:
      return "O pedido já foi entregue. Veja a contestação no Mercado Pago e guarde o comprovante da entrega.";
    case OrderStatus.CANCELED:
      return "O pedido está cancelado: não envie nada. Veja a contestação no Mercado Pago.";
    default:
      return "Veja a contestação no Mercado Pago antes de enviar ou entregar o pedido. O dinheiro pode não ficar com a loja.";
  }
}

const PAYMENT_METHOD_LABELS: ReadonlyMap<string, string> = new Map([
  ["pix", "Pix"],
  ["credit_card", "Cartão de crédito"],
  ["debit_card", "Cartão de débito"],
  ["account_money", "Saldo do Mercado Pago"],
]);

/** O Mercado Pago tem outros meios e pode criar mais. */
export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHOD_LABELS.get(method) ?? "Mercado Pago";
}

/** Horário e valor ainda precisam ser combinados com quem comprou. */
export function needsArranging({
  status,
  delivery,
}: Pick<Order, "status" | "delivery">): boolean {
  return (
    delivery.method === DeliveryMethod.COURIER_ARRANGED &&
    (status === OrderStatus.PAID || status === OrderStatus.PREPARING)
  );
}

/** Transportadora com o pacote saindo, ou já na rua para corrigir. */
export function hasTrackingField({
  status,
  delivery,
}: Pick<Order, "status" | "delivery">): boolean {
  return (
    delivery.method === DeliveryMethod.CARRIER &&
    (status === OrderStatus.PREPARING || status === OrderStatus.SHIPPED)
  );
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function itemCountText(count: number): string {
  return plural(count, "item", "itens");
}

/**
 * Produção mais entrega, contadas do pagamento. A transportadora conta só dias
 * úteis, depois do envio: somar os dois daria um prazo curto demais.
 */
export function deadlineText({
  productionDays,
  delivery,
}: Pick<Order, "productionDays" | "delivery">): string {
  const { days } = delivery;
  if (days === null) {
    return productionDays === 0
      ? "A combinar"
      : `${plural(productionDays, "dia", "dias")} de produção, e a entrega a combinar`;
  }
  if (delivery.method === DeliveryMethod.CARRIER && days > 0) {
    const arrival = `${plural(days, "dia útil", "dias úteis")} de entrega`;
    return productionDays === 0
      ? arrival
      : `${plural(productionDays, "dia", "dias")} de produção e ${arrival}`;
  }
  const total = productionDays + days;
  if (total === 0) return "No mesmo dia";
  const text = plural(total, "dia", "dias");
  return productionDays > 0 && days > 0
    ? `${text} (${productionDays} de produção e ${days} de entrega)`
    : text;
}

export function addressLines(address: OrderAddress): string[] {
  const { street, number, complement, district, city, state } = address;
  return [
    [`${street}, ${number}`, complement].filter(Boolean).join(", "),
    `${district}, ${city} - ${state}`,
    `CEP ${formatPostalCode(address.postalCode)}`,
  ];
}

/** `phone` já vem só com DDD e número. */
export function whatsappUrl(phone: string): string {
  return `https://wa.me/55${phone}`;
}
