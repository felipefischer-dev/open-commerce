import {
  CART_MAX_ITEMS,
  CART_MAX_QUANTITY,
  DeliveryMethod,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  normalizeDocument,
  normalizePhone,
  STORE_EMAIL_MAX_LENGTH,
} from "@open-commerce/shared";
import { z } from "zod";
import {
  CITY_MAX_LENGTH,
  postalCode,
  state,
} from "../../utils/address-schema.js";
import { hasDuplicates } from "../../utils/text.js";
import { objectId, text } from "../products/products.schema.js";

const quantityMessage = `Informe a quantidade entre 1 e ${CART_MAX_QUANTITY}`;

const cartItemSchema = z.object(
  {
    slug: z.string("Produto inválido").min(1, "Produto inválido").max(200),
    variantId: objectId,
    quantity: z
      .number(quantityMessage)
      .int(quantityMessage)
      .min(1, quantityMessage)
      .max(CART_MAX_QUANTITY, quantityMessage),
  },
  "Item inválido",
);

export type CartItemInput = z.infer<typeof cartItemSchema>;

function cart<T extends z.ZodType<CartItemInput>>(item: T) {
  return z
    .array(item, "Informe os itens do carrinho")
    .max(CART_MAX_ITEMS, `O carrinho pode ter até ${CART_MAX_ITEMS} itens`)
    .refine(
      (items) => !hasDuplicates(items.map(({ variantId }) => variantId)),
      "O carrinho tem o mesmo item repetido",
    );
}

/** O preço que a pessoa viu; a API confere, nunca usa. */
function seenPrice(message: string) {
  return z.number(message).int(message).min(0, message);
}

const city = text("a cidade", 1, CITY_MAX_LENGTH);

const destinationSchema = z.object(
  { postalCode, city, state },
  "Informe o destino da entrega",
);

export type DestinationInput = z.infer<typeof destinationSchema>;

export const quoteSchema = z.object(
  { items: cart(cartItemSchema), destination: destinationSchema.nullable() },
  "Informe os itens do carrinho",
);

export type QuoteInput = z.infer<typeof quoteSchema>;

const addressSchema = z.object(
  {
    postalCode,
    street: text("a rua", 1, 160),
    number: text("o número", 1, 20),
    complement: text("o complemento", 0, 80),
    district: text("o bairro", 1, 100),
    city,
    state,
  },
  "Informe o endereço de entrega",
);

const orderFieldsSchema = z.object(
  {
    idempotencyKey: z.uuid("Chave do pedido inválida").toLowerCase(),
    items: cart(
      cartItemSchema.extend({
        unitPriceCents: seenPrice("Informe o preço do item"),
      }),
    ).min(1, "O carrinho está vazio"),
    customer: z.object(
      {
        name: text("o seu nome", 1, 120),
        email: text("o seu e-mail", 1, STORE_EMAIL_MAX_LENGTH)
          .toLowerCase()
          .refine(isValidEmail, "Confira o e-mail, como nome@exemplo.com.br"),
        phone: z
          .string("Informe o telefone")
          .transform(normalizePhone)
          .refine(
            isValidPhone,
            "Informe o telefone com DDD, como (11) 98765-4321",
          ),
        document: z
          .string("Informe o CPF ou CNPJ")
          .transform(normalizeDocument)
          .refine(
            (value) => value === "" || isValidDocument(value),
            "Confira o CPF ou CNPJ: os números não batem",
          ),
      },
      "Informe os seus dados",
    ),
    deliveryOptionId: z
      .string("Escolha a forma de entrega")
      .min(1, "Escolha a forma de entrega")
      .max(200),
    deliveryPriceCents: seenPrice("Informe o preço da entrega").nullable(),
    address: addressSchema.nullable(),
    note: text("a observação", 0, 500),
  },
  "Informe os dados do pedido",
);

/** Na retirada o endereço não conta, então nem um incompleto atrapalha. */
function dropPickupAddress(body: unknown): unknown {
  if (typeof body !== "object" || body === null) return body;
  if (!("deliveryOptionId" in body)) return body;
  return body.deliveryOptionId === DeliveryMethod.PICKUP
    ? { ...body, address: null }
    : body;
}

/** "carrier:<serviço>". */
export function isCarrierOption(deliveryOptionId: string): boolean {
  return deliveryOptionId.startsWith(`${DeliveryMethod.CARRIER}:`);
}

export const placeOrderSchema = z.preprocess(
  dropPickupAddress,
  orderFieldsSchema
    .refine(
      (order) =>
        order.address !== null ||
        order.deliveryOptionId === DeliveryMethod.PICKUP,
      { path: ["address"], message: "Informe o endereço de entrega" },
    )
    .refine(
      (order) =>
        order.customer.document !== "" ||
        !isCarrierOption(order.deliveryOptionId),
      {
        path: ["customer", "document"],
        message: "Informe o CPF ou CNPJ para o envio.",
      },
    ),
);

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;

export const orderTokenParamsSchema = z.object({ token: z.string().max(200) });

export const postalCodeParamsSchema = z.object({ postalCode });
