import { randomBytes } from "node:crypto";
import {
  CartItemStatus,
  ORDER_PAYMENT_WINDOW_MINUTES,
  OrderStatus,
} from "@open-commerce/shared";
import { Types } from "mongoose";
import { createIpThrottle } from "../../internal/ip-throttle.js";
import { CounterModel } from "../../models/counter.model.js";
import { OrderModel } from "../../models/order.model.js";
import { httpError, isDuplicateKey } from "../../utils/errors.js";
import { OrderStockService } from "../orders/order-stock.service.js";
import type { PlaceOrderInput } from "./checkout.schema.js";
import { CheckoutService } from "./checkout.service.js";

/** Pedidos esperando pagamento que um e-mail pode ter ao mesmo tempo. */
const MAX_OPEN_ORDERS = 3;
const COUNTER_ID = "orders";
/** O primeiro pedido é o 1001. */
const NUMBER_OFFSET = 1000;

const countNewOrder = createIpThrottle({
  windowMs: 60 * 60_000,
  max: 20,
  message: "Muitos pedidos deste endereço. Tente de novo mais tarde.",
});

export interface PlacedOrderDto {
  token: string;
  number: number;
  paymentUrl: string | null;
}

function beingCreated() {
  return httpError(409, "Seu pedido está sendo criado. Aguarde um instante.");
}

function priceChanged() {
  return httpError(
    409,
    "O preço mudou desde que você abriu a página. Confira o pedido e tente de novo.",
  );
}

function soldOut(name: string) {
  return httpError(
    409,
    name === ""
      ? "Um dos produtos não está mais disponível. Confira o carrinho."
      : `${name} não está mais disponível nessa quantidade. Confira o carrinho.`,
  );
}

function tooManyOpen() {
  return httpError(
    429,
    "Você já tem pedidos esperando pagamento. Pague um deles ou aguarde o prazo acabar.",
  );
}

function tooSlow() {
  return httpError(409, "O pedido demorou demais. Tente de novo.");
}

/** O pedido que essa chave já criou, para responder o mesmo de novo. */
async function findPlaced(
  idempotencyKey: string,
): Promise<PlacedOrderDto | null> {
  const row = await OrderModel.findOne({ idempotencyKey })
    .select("token number paymentUrl placedAt")
    .lean();
  if (!row) return null;
  if (row.placedAt === null || row.number === null) throw beingCreated();
  return { token: row.token, number: row.number, paymentUrl: row.paymentUrl };
}

/** Compara o que a pessoa viu com os dados de agora. */
async function check(input: PlaceOrderInput) {
  const cart = await CheckoutService.priceCart({
    items: input.items,
    destination: input.address,
  });
  if (!cart.enabled) {
    throw httpError(409, "A loja ainda não fecha pedidos pelo site.");
  }
  const missing = cart.lines.find(
    ({ item }) => item.status !== CartItemStatus.OK,
  );
  if (missing) throw soldOut(missing.item.name);

  const delivery = cart.deliveryOptions.find(
    ({ id }) => id === input.deliveryOptionId,
  );
  if (!delivery) {
    throw httpError(
      409,
      "Essa forma de entrega não está disponível para o endereço. Escolha outra.",
    );
  }
  // `priceCart` devolve os itens na ordem em que chegaram.
  const samePrices = input.items.every(
    ({ unitPriceCents }, index) =>
      cart.lines[index]?.item.unitPriceCents === unitPriceCents,
  );
  if (!samePrices || delivery.priceCents !== input.deliveryPriceCents) {
    throw priceChanged();
  }

  const open = await OrderModel.countDocuments({
    "customer.email": input.customer.email,
    status: OrderStatus.AWAITING_PAYMENT,
    placedAt: { $ne: null },
  });
  if (open >= MAX_OPEN_ORDERS) throw tooManyOpen();
  return { cart, delivery };
}

/**
 * O limite por e-mail que vale entre envios simultâneos: o índice único não
 * deixa dois pedidos em aberto na mesma vaga. Ordenar os pedidos pelo `_id` não
 * bastaria, porque ele é gerado antes da gravação e pode chegar fora de ordem.
 */
async function takeOpenSlot(orderId: Types.ObjectId): Promise<void> {
  for (let openSlot = 1; openSlot <= MAX_OPEN_ORDERS; openSlot += 1) {
    try {
      const taken = await OrderModel.updateOne(
        {
          _id: orderId,
          placedAt: null,
          status: OrderStatus.AWAITING_PAYMENT,
        },
        { $set: { openSlot } },
      );
      if (taken.matchedCount === 0) throw tooSlow();
      return;
    } catch (error) {
      if (!isDuplicateKey(error, "openSlot")) throw error;
    }
  }
  throw tooManyOpen();
}

/**
 * Reservar sempre na mesma ordem: com os mesmos itens em ordem trocada, dois
 * pedidos levariam a última unidade um do outro e os dois seriam recusados.
 */
function inStockOrder<T extends { productId: string; variantId: string }>(
  items: readonly T[],
): T[] {
  const key = ({ productId, variantId }: T) => `${productId}:${variantId}`;
  return items.toSorted((a, b) => (key(a) < key(b) ? -1 : 1));
}

async function takeNumber(): Promise<number> {
  const counter = await CounterModel.findOneAndUpdate(
    { _id: COUNTER_ID },
    { $inc: { value: 1 } },
    { upsert: true, returnDocument: "after" },
  ).lean();
  return NUMBER_OFFSET + counter.value;
}

export async function place(
  input: PlaceOrderInput,
  ip: string,
): Promise<PlacedOrderDto> {
  const { idempotencyKey } = input;
  // Antes da conferência: o próprio pedido já ocupa o estoque e conta no
  // limite do e-mail, e a repetição seria recusada por causa dele.
  const repeated = await findPlaced(idempotencyKey);
  if (repeated) return repeated;
  countNewOrder(ip);

  let checked: Awaited<ReturnType<typeof check>>;
  try {
    checked = await check(input);
  } catch (error) {
    // Um envio igual, em paralelo, pode ter levado a última unidade.
    const parallel = await findPlaced(idempotencyKey);
    if (parallel) return parallel;
    throw error;
  }
  const { cart, delivery } = checked;

  const order = {
    _id: new Types.ObjectId(),
    token: randomBytes(32).toString("base64url"),
    idempotencyKey,
    items: cart.lines.map(({ item, productId, reserved }) => ({
      productId,
      variantId: item.variantId,
      slug: item.slug,
      name: item.name,
      variantLabel: item.variantLabel,
      thumbUrl: item.thumbUrl,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      reserved,
    })),
    subtotalCents: cart.subtotalCents,
    deliveryCents: delivery.priceCents,
    totalCents: cart.subtotalCents + (delivery.priceCents ?? 0),
    productionDays: cart.productionDays,
    customer: input.customer,
    delivery: {
      optionId: delivery.id,
      method: delivery.method,
      name: delivery.name,
      description: delivery.description,
      days: delivery.days,
    },
    address: input.address,
    note: input.note,
  };

  // A corrida entre envios iguais só se resolve com o índice único já criado.
  await OrderModel.init();
  try {
    await OrderModel.create(order);
  } catch (error) {
    if (!isDuplicateKey(error, "idempotencyKey")) throw error;
    const parallel = await findPlaced(idempotencyKey);
    if (parallel) return parallel;
    throw beingCreated();
  }

  try {
    await takeOpenSlot(order._id);
    for (const item of inStockOrder(order.items)) {
      if (!item.reserved) continue;
      if (!(await OrderStockService.reserve(order._id, item))) {
        throw soldOut(item.name);
      }
    }

    const number = await takeNumber();
    const now = new Date();
    const placed = await OrderModel.updateOne(
      // A situação muda quando a varredura desiste do pedido.
      {
        _id: order._id,
        placedAt: null,
        status: OrderStatus.AWAITING_PAYMENT,
      },
      {
        $set: {
          number,
          placedAt: now,
          expiresAt: new Date(
            now.getTime() + ORDER_PAYMENT_WINDOW_MINUTES * 60_000,
          ),
          history: [{ status: OrderStatus.AWAITING_PAYMENT, at: now }],
        },
      },
    );
    if (placed.matchedCount === 0) throw tooSlow();
    return { token: order.token, number, paymentUrl: null };
  } catch (error) {
    try {
      await OrderStockService.discard(order);
    } catch (failure) {
      // A varredura desfaz depois; quem comprou precisa saber do erro original.
      OrderStockService.logFailure("desfazer", order._id, failure);
    }
    throw error;
  }
}

export * as PlaceOrderService from "./place-order.service.js";
