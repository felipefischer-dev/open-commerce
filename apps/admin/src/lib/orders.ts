import {
  DeliveryMethod,
  formatPostalCode,
  nextOrderStatus,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import type { Order, OrderAddress } from "@/lib/types";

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
}: Pick<Order, "status" | "cancelReason" | "delivery">): {
  title: string;
  text: string;
} {
  const pickup = delivery.method === DeliveryMethod.PICKUP;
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
    case OrderStatus.CANCELED:
      return { title: "Pedido cancelado", text: cancelText(cancelReason) };
  }
}

function cancelText(reason: OrderCancelReason | null): string {
  switch (reason) {
    case OrderCancelReason.PAYMENT_EXPIRED:
      return "O pagamento não chegou no prazo, e o pedido foi cancelado sozinho. As unidades reservadas voltaram ao estoque.";
    case OrderCancelReason.STORE:
      return "A loja cancelou antes do pagamento. As unidades reservadas voltaram ao estoque.";
    default:
      return "O motivo não foi registrado.";
  }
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

/** Produção mais entrega, contadas do pagamento. */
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
