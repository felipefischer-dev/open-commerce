import {
  type DeliveryMethod,
  nextOrderStatus,
  OrderCancelReason,
  OrderStatus,
} from "@open-commerce/shared";
import { Types } from "mongoose";
import { type Order, OrderModel } from "../../models/order.model.js";
import { ProductModel } from "../../models/product.model.js";
import { httpError } from "../../utils/errors.js";
import { OrderStockService } from "./order-stock.service.js";
import type { AdvanceOrderInput, ListOrdersInput } from "./orders.schema.js";

const PAGE_SIZE = 20;
/** Tempo de sobra para um pedido terminar de ser criado. */
const UNPLACED_LIMIT_MS = 10 * 60_000;

export interface OrderAddressDto {
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
}

/** O que a página de acompanhamento mostra: sem contato nem documento. */
export interface PublicOrderDto {
  number: number;
  status: OrderStatus;
  cancelReason: OrderCancelReason | null;
  createdAt: string;
  /** Só enquanto espera o pagamento. */
  expiresAt: string | null;
  items: {
    slug: string;
    name: string;
    variantLabel: string;
    thumbUrl: string | null;
    quantity: number;
    unitPriceCents: number;
  }[];
  subtotalCents: number;
  deliveryCents: number | null;
  totalCents: number;
  delivery: {
    method: DeliveryMethod;
    name: string;
    description: string;
    days: number | null;
  };
  productionDays: number;
  address: OrderAddressDto | null;
  trackingCode: string;
  paymentUrl: string | null;
  history: { status: OrderStatus; at: string }[];
}

export interface OrderDto extends PublicOrderDto {
  id: string;
  token: string;
  customer: { name: string; email: string; phone: string; document: string };
  note: string;
}

export interface OrderSummaryDto {
  id: string;
  number: number;
  status: OrderStatus;
  customerName: string;
  deliveryMethod: DeliveryMethod;
  totalCents: number;
  /** Soma das quantidades. */
  itemCount: number;
  createdAt: string;
}

export interface OrderPageDto {
  items: OrderSummaryDto[];
  page: number;
  pageCount: number;
  total: number;
  /** Ignora o filtro de situação e respeita a busca. */
  counts: Record<OrderStatus, number>;
}

type OrderLean = Omit<Order, "id" | "_id"> & { _id: Types.ObjectId };

/** Pedidos ainda em criação não existem para ninguém. */
const placed = { placedAt: { $ne: null } };

function orderNumber({ _id, number }: Pick<OrderLean, "_id" | "number">) {
  if (number === null) throw new Error(`Pedido ${_id} sem número`);
  return number;
}

function toPublicOrder(row: OrderLean): PublicOrderDto {
  const { address, delivery } = row;
  return {
    number: orderNumber(row),
    status: row.status,
    cancelReason: row.cancelReason,
    createdAt: row.createdAt.toISOString(),
    expiresAt:
      row.status === OrderStatus.AWAITING_PAYMENT
        ? (row.expiresAt?.toISOString() ?? null)
        : null,
    items: row.items.map((item) => ({
      slug: item.slug,
      name: item.name,
      variantLabel: item.variantLabel,
      thumbUrl: item.thumbUrl,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    })),
    subtotalCents: row.subtotalCents,
    deliveryCents: row.deliveryCents,
    totalCents: row.totalCents,
    delivery: {
      method: delivery.method,
      name: delivery.name,
      description: delivery.description,
      days: delivery.days,
    },
    productionDays: row.productionDays,
    address: address
      ? {
          postalCode: address.postalCode,
          street: address.street,
          number: address.number,
          complement: address.complement,
          district: address.district,
          city: address.city,
          state: address.state,
        }
      : null,
    trackingCode: row.trackingCode,
    paymentUrl: row.paymentUrl,
    history: row.history.map(({ status, at }) => ({
      status,
      at: at.toISOString(),
    })),
  };
}

function toOrder(row: OrderLean): OrderDto {
  const { customer } = row;
  return {
    ...toPublicOrder(row),
    id: String(row._id),
    token: row.token,
    customer: {
      name: customer.name,
      email: customer.email,
      phone: customer.phone,
      document: customer.document,
    },
    note: row.note,
  };
}

type SummaryLean = Pick<
  OrderLean,
  | "_id"
  | "number"
  | "status"
  | "customer"
  | "delivery"
  | "totalCents"
  | "items"
  | "createdAt"
>;

function toSummary(row: SummaryLean): OrderSummaryDto {
  return {
    id: String(row._id),
    number: orderNumber(row),
    status: row.status,
    customerName: row.customer.name,
    deliveryMethod: row.delivery.method,
    totalCents: row.totalCents,
    itemCount: row.items.reduce((total, { quantity }) => total + quantity, 0),
    createdAt: row.createdAt.toISOString(),
  };
}

function orderNotFound() {
  return httpError(404, "Pedido não encontrado");
}

function staleOrder() {
  return httpError(
    409,
    "Este pedido mudou. Recarregue para ver a situação atual.",
  );
}

function searchFilter(q: string) {
  if (q === "") return {};
  const text = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  return {
    $or: [
      { "customer.name": text },
      { "customer.email": text },
      ...(/^\d+$/.test(q) ? [{ number: Number(q) }] : []),
    ],
  };
}

export async function list({
  status,
  q,
  page,
}: ListOrdersInput): Promise<OrderPageDto> {
  const found = { ...placed, ...searchFilter(q) };
  const [rows, groups] = await Promise.all([
    OrderModel.find(status === undefined ? found : { ...found, status })
      .select("number status customer delivery totalCents items createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    OrderModel.aggregate<{ _id: OrderStatus; count: number }>([
      { $match: found },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
  ]);

  const counts: Record<OrderStatus, number> = {
    [OrderStatus.AWAITING_PAYMENT]: 0,
    [OrderStatus.PAID]: 0,
    [OrderStatus.PREPARING]: 0,
    [OrderStatus.READY]: 0,
    [OrderStatus.SHIPPED]: 0,
    [OrderStatus.DELIVERED]: 0,
    [OrderStatus.CANCELED]: 0,
  };
  for (const group of groups) counts[group._id] = group.count;
  const total =
    status === undefined
      ? Object.values(counts).reduce((sum, count) => sum + count, 0)
      : counts[status];

  return {
    items: rows.map(toSummary),
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    total,
    counts,
  };
}

export async function read(id: string): Promise<OrderDto> {
  const row = await OrderModel.findOne({ _id: id, ...placed }).lean();
  if (!row) throw orderNotFound();
  return toOrder(row);
}

export async function readByToken(token: string): Promise<PublicOrderDto> {
  const row = await OrderModel.findOne({ token, ...placed }).lean();
  if (!row) throw orderNotFound();
  return toPublicOrder(row);
}

/** A situação já está gravada: se o estoque falhar, a varredura termina. */
async function finishStock(order: OrderLean): Promise<void> {
  try {
    await OrderStockService.finish(order);
  } catch (error) {
    OrderStockService.logFailure("acertar", order._id, error);
  }
}

function checkTransition(
  method: DeliveryMethod,
  { from, to }: AdvanceOrderInput,
): void {
  if (to === OrderStatus.CANCELED) {
    if (from === OrderStatus.AWAITING_PAYMENT) return;
    throw httpError(
      409,
      from === OrderStatus.CANCELED
        ? "Este pedido já está cancelado."
        : "Para cancelar um pedido pago, é preciso devolver o dinheiro.",
    );
  }
  if (to !== nextOrderStatus(from, method)) {
    throw httpError(409, "Este pedido não pode ir para essa situação.");
  }
}

export async function advance(
  id: string,
  input: AdvanceOrderInput,
): Promise<OrderDto> {
  const { from, to, trackingCode } = input;
  const current = await OrderModel.findOne({ _id: id, ...placed })
    .select("status delivery")
    .lean();
  if (!current) throw orderNotFound();
  if (current.status !== from) throw staleOrder();

  const correction = from === OrderStatus.SHIPPED && to === from;
  if (!correction) checkTransition(current.delivery.method, input);
  if (correction && trackingCode === undefined) {
    throw httpError(400, "Informe o código de rastreio");
  }
  if (to !== OrderStatus.SHIPPED && trackingCode) {
    throw httpError(400, "O código de rastreio só entra em pedido enviado");
  }

  const updated = await OrderModel.findOneAndUpdate(
    { _id: id, status: from, ...placed },
    {
      $set: {
        status: to,
        ...(to === OrderStatus.SHIPPED && trackingCode !== undefined
          ? { trackingCode }
          : {}),
        ...(to === OrderStatus.CANCELED
          ? { cancelReason: OrderCancelReason.STORE }
          : {}),
      },
      ...(correction
        ? {}
        : { $push: { history: { status: to, at: new Date() } } }),
    },
    { returnDocument: "after" },
  ).lean();
  if (!updated) throw staleOrder();
  await finishStock(updated);
  return toOrder(updated);
}

/** Falso quando o pedido não esperava pagamento: já pago ou já cancelado. */
export async function markPaid(orderId: string): Promise<boolean> {
  const now = new Date();
  const result = await OrderModel.updateOne(
    { _id: orderId, status: OrderStatus.AWAITING_PAYMENT, ...placed },
    {
      $set: { status: OrderStatus.PAID, paidAt: now },
      $push: { history: { status: OrderStatus.PAID, at: now } },
    },
  );
  return result.modifiedCount === 1;
}

async function expire(orderId: Types.ObjectId, now: Date): Promise<void> {
  // O pagamento pode ter chegado depois da busca.
  const canceled = await OrderModel.findOneAndUpdate(
    {
      _id: orderId,
      status: OrderStatus.AWAITING_PAYMENT,
      expiresAt: { $lte: now },
      ...placed,
    },
    {
      $set: {
        status: OrderStatus.CANCELED,
        cancelReason: OrderCancelReason.PAYMENT_EXPIRED,
      },
      $push: { history: { status: OrderStatus.CANCELED, at: now } },
    },
    { returnDocument: "after" },
  ).lean();
  if (canceled) await OrderStockService.finish(canceled);
}

/** Um pedido com problema vira log e não segura os outros. */
async function forEachOrder<T extends { _id: Types.ObjectId }>(
  orders: readonly T[],
  action: string,
  run: (order: T) => Promise<void>,
): Promise<void> {
  for (const order of orders) {
    try {
      await run(order);
    } catch (error) {
      OrderStockService.logFailure(action, order._id, error);
    }
  }
}

/**
 * Reservas antigas de pedidos que não existem mais. Acontece quando a varredura
 * apaga um pedido travado, e ele ainda reserva antes de o processo cair. Um
 * pedido em criação fica de fora: é gravado antes de reservar e é recente.
 */
async function findOrphans(limit: Date) {
  // Sem índice: a lista de produtos é pequena, e ele pesaria em cada venda.
  const products = await ProductModel.find({
    "reservations.0": { $exists: true },
  })
    .select("reservations")
    .lean();
  const old = products.flatMap(({ _id, reservations }) =>
    reservations.flatMap(({ orderId, variantId, quantity }) => {
      if (!Types.ObjectId.isValid(orderId)) return [];
      const order = new Types.ObjectId(orderId);
      if (order.getTimestamp() >= limit) return [];
      const item = {
        productId: String(_id),
        variantId,
        quantity,
        reserved: true,
      };
      return [{ _id: order, items: [item] }];
    }),
  );
  // Depois dos produtos: um pedido que sumiu daqui não volta a existir.
  const existing = await OrderModel.find({
    _id: { $in: old.map(({ _id }) => _id) },
  })
    .select("_id")
    .lean();
  const known = new Set(existing.map(({ _id }) => String(_id)));
  return old.filter(({ _id }) => !known.has(String(_id)));
}

/**
 * Cancela os pedidos vencidos e termina o que uma queda deixou pela metade.
 * Cada passo é uma escrita condicional, então duas varreduras podem coincidir.
 */
export async function sweep(now = new Date()): Promise<void> {
  const unplacedLimit = new Date(now.getTime() - UNPLACED_LIMIT_MS);
  const expired = await OrderModel.find({
    status: OrderStatus.AWAITING_PAYMENT,
    expiresAt: { $lte: now },
    ...placed,
  })
    .select("_id")
    .lean();
  await forEachOrder(expired, "expirar", ({ _id }) => expire(_id, now));

  const unsettled = await OrderModel.find({
    status: { $in: [OrderStatus.CANCELED, OrderStatus.DELIVERED] },
    stockSettled: false,
    ...placed,
  })
    .select("status items")
    .lean();
  await forEachOrder(unsettled, "acertar", OrderStockService.finish);

  const abandoned = await OrderModel.find({
    placedAt: null,
    createdAt: { $lt: unplacedLimit },
  })
    .select("items")
    .lean();
  await forEachOrder(abandoned, "descartar", OrderStockService.discard);

  await forEachOrder(
    await findOrphans(unplacedLimit),
    "devolver a reserva sem",
    OrderStockService.release,
  );
}

export * as OrdersService from "./orders.service.js";
