import { OrderStatus, ProductStatus } from "@open-commerce/shared";
import { Types } from "mongoose";
import {
  type Order,
  type OrderItem,
  OrderModel,
} from "../../models/order.model.js";
import { ProductModel } from "../../models/product.model.js";

type StockItem = Pick<
  OrderItem,
  "productId" | "variantId" | "quantity" | "reserved"
>;

interface StockOrder {
  _id: Types.ObjectId;
  items: readonly StockItem[];
}

/** Venda e devolução não reordenam a lista do painel, que segue o `updatedAt`. */
const keepUpdatedAt = { timestamps: false };

export function logFailure(
  action: string,
  orderId: Types.ObjectId,
  error: unknown,
): void {
  const reason = error instanceof Error ? error.message : String(error);
  console.error(`Falha ao ${action} o pedido ${orderId}: ${reason}`);
}

/**
 * Tira do estoque e anota a reserva na mesma escrita. Falso quando não há
 * unidades. A revisão sobe para um formulário aberto no painel receber 409, em
 * vez de gravar o estoque antigo por cima.
 */
export async function reserve(
  orderId: Types.ObjectId,
  { productId, variantId, quantity }: StockItem,
): Promise<boolean> {
  const reservation = { orderId: String(orderId), variantId };
  const result = await ProductModel.updateOne(
    {
      _id: productId,
      status: ProductStatus.PUBLISHED,
      variants: {
        $elemMatch: {
          _id: new Types.ObjectId(variantId),
          active: true,
          stock: { $gte: quantity },
        },
      },
      reservations: { $not: { $elemMatch: reservation } },
    },
    {
      $inc: { "variants.$[sold].stock": -quantity, revision: 1 },
      $push: { reservations: { ...reservation, quantity } },
    },
    {
      ...keepUpdatedAt,
      arrayFilters: [{ "sold._id": new Types.ObjectId(variantId) }],
    },
  );
  return result.modifiedCount === 1;
}

/** Devolve ao estoque. Repetir não devolve de novo: a reserva já saiu. */
export async function release({ _id, items }: StockOrder): Promise<void> {
  for (const { productId, variantId, quantity, reserved } of items) {
    if (!reserved) continue;
    const reservation = { orderId: String(_id), variantId };
    const reservations = { $elemMatch: reservation };
    const variant = new Types.ObjectId(variantId);
    const returned = await ProductModel.updateOne(
      { _id: productId, reservations, "variants._id": variant },
      {
        $inc: { "variants.$[returned].stock": quantity, revision: 1 },
        $pull: { reservations: reservation },
      },
      { ...keepUpdatedAt, arrayFilters: [{ "returned._id": variant }] },
    );
    if (returned.matchedCount > 0) continue;
    // A loja apagou a variação: não há estoque para receber as unidades.
    await ProductModel.updateOne(
      { _id: productId, reservations, "variants._id": { $ne: variant } },
      { $pull: { reservations: reservation } },
      keepUpdatedAt,
    );
  }
}

/** As unidades saíram de vez: some a reserva e o estoque fica como está. */
async function settle({ _id, items }: StockOrder): Promise<void> {
  for (const { productId, variantId, reserved } of items) {
    if (!reserved) continue;
    await ProductModel.updateOne(
      { _id: productId },
      { $pull: { reservations: { orderId: String(_id), variantId } } },
      keepUpdatedAt,
    );
  }
}

/** Acerta o estoque de um pedido já gravado como cancelado ou entregue. */
export async function finish(
  order: StockOrder & Pick<Order, "status">,
): Promise<void> {
  if (order.status === OrderStatus.CANCELED) await release(order);
  else if (order.status === OrderStatus.DELIVERED) await settle(order);
  else return;
  await OrderModel.updateOne(
    { _id: order._id },
    { $set: { stockSettled: true } },
  );
}

/**
 * Desfaz um pedido que não chegou a ser feito. A situação muda antes da
 * devolução: sem isso, o pedido poderia ficar pronto com o estoque já devolvido.
 */
export async function discard(order: StockOrder): Promise<void> {
  const unplaced = { _id: order._id, placedAt: null };
  const claimed = await OrderModel.updateOne(unplaced, {
    $set: { status: OrderStatus.CANCELED },
  });
  // Sem o pedido no banco (a varredura já apagou), ainda pode haver reserva.
  if (
    claimed.matchedCount === 0 &&
    (await OrderModel.exists({ _id: order._id }))
  ) {
    return;
  }
  await release(order);
  await OrderModel.deleteOne(unplaced);
}

export * as OrderStockService from "./order-stock.service.js";
