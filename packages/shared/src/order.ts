/** Situação de um pedido. */
export enum OrderStatus {
  AWAITING_PAYMENT = "awaiting_payment",
  PAID = "paid",
  PREPARING = "preparing",
  READY = "ready",
  SHIPPED = "shipped",
  DELIVERED = "delivered",
  CANCELED = "canceled",
}

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  [OrderStatus.AWAITING_PAYMENT]: "Aguardando pagamento",
  [OrderStatus.PAID]: "Pago",
  [OrderStatus.PREPARING]: "Em preparo",
  [OrderStatus.READY]: "Pronto para retirada",
  [OrderStatus.SHIPPED]: "Enviado",
  [OrderStatus.DELIVERED]: "Entregue",
  [OrderStatus.CANCELED]: "Cancelado",
};

export enum OrderCancelReason {
  PAYMENT_EXPIRED = "payment_expired",
  STORE = "store",
  /** O dinheiro voltou sem o cancelamento ter passado pelo painel. */
  REFUNDED = "refunded",
}

/** E-mails que um pedido manda. */
export enum OrderEmailKind {
  RECEIVED = "received",
  PAID = "paid",
  /** O único que vai para a loja. */
  NEW_ORDER = "new_order",
  READY = "ready",
  SHIPPED = "shipped",
  CANCELED = "canceled",
}

/** Como o pedido chega a quem comprou. */
export enum DeliveryMethod {
  PICKUP = "pickup",
  /** Motoboy da loja, com faixas de preço. */
  COURIER = "courier",
  /** Horário e valor combinados pelo WhatsApp. */
  COURIER_ARRANGED = "courier_arranged",
  CARRIER = "carrier",
}

export const DELIVERY_METHOD_LABELS: Record<DeliveryMethod, string> = {
  [DeliveryMethod.PICKUP]: "Retirada na loja",
  [DeliveryMethod.COURIER]: "Motoboy da loja",
  [DeliveryMethod.COURIER_ARRANGED]: "Entrega combinada pelo WhatsApp",
  [DeliveryMethod.CARRIER]: "Transportadora",
};

/** Situação de um item do carrinho conferido pela API. */
export enum CartItemStatus {
  OK = "ok",
  UNAVAILABLE = "unavailable",
  NOT_ENOUGH = "not_enough",
}

export const CART_MAX_ITEMS = 30;
export const CART_MAX_QUANTITY = 99;
export const ORDER_PAYMENT_WINDOW_MINUTES = 60;
export const DELIVERY_MAX_TIERS = 20;

/** Para onde a loja pode levar o pedido, menos o cancelamento. */
export function nextOrderStatus(
  status: OrderStatus,
  method: DeliveryMethod,
): OrderStatus | null {
  switch (status) {
    case OrderStatus.PAID:
      return OrderStatus.PREPARING;
    case OrderStatus.PREPARING:
      return method === DeliveryMethod.PICKUP
        ? OrderStatus.READY
        : OrderStatus.SHIPPED;
    case OrderStatus.READY:
    case OrderStatus.SHIPPED:
      return OrderStatus.DELIVERED;
    default:
      return null;
  }
}

/** Só os dígitos do CEP. */
export function normalizePostalCode(text: string): string {
  return text.replace(/\D/g, "");
}

/** CEP já normalizado. */
export function isValidPostalCode(value: string): boolean {
  return /^\d{8}$/.test(value);
}

/** "80000-000". */
export function formatPostalCode(value: string): string {
  return value.replace(/^(\d{5})(\d{3})$/, "$1-$2");
}
