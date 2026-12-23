import { STORE_EMAIL_MAX_LENGTH } from "@open-commerce/shared";
import { CART_MAX_LENGTH, parseItems } from "./cart";
import { parseDestination } from "./quote-input";
import type { OrderAddress, OrderInput } from "./types";

/** Os mesmos limites da API, que confere tudo de novo. */
export const MAX_LENGTHS = {
  name: 120,
  email: STORE_EMAIL_MAX_LENGTH,
  phone: 30,
  document: 30,
  street: 160,
  number: 20,
  complement: 80,
  district: 100,
  note: 500,
} as const;

/** O carrinho e os textos, com folga para acentos e emojis. */
export const ORDER_MAX_BYTES = CART_MAX_LENGTH * 2;

const OPTION_ID_MAX_LENGTH = 200;
const KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null;
}

function isPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Null se algum não é texto ou passa do tamanho; o que mais vier fica de fora. */
function pick<K extends keyof typeof MAX_LENGTHS>(
  value: unknown,
  names: readonly K[],
): Record<K, string> | null {
  if (!isFields(value)) return null;
  const picked = {} as Record<K, string>;
  for (const name of names) {
    const text = value[name];
    if (typeof text !== "string" || text.length > MAX_LENGTHS[name]) {
      return null;
    }
    picked[name] = text;
  }
  return picked;
}

function parsePricedItems(value: unknown): OrderInput["items"] | null {
  const items = parseItems(value);
  if (!items || !Array.isArray(value) || items.length === 0) return null;
  const priced = items.flatMap((item, index) => {
    const { unitPriceCents }: Fields = value[index];
    return isPrice(unitPriceCents) ? [{ ...item, unitPriceCents }] : [];
  });
  return priced.length === items.length ? priced : null;
}

function parseAddress(value: unknown): OrderAddress | null {
  const destination = parseDestination(value);
  const rest = pick(value, ["street", "number", "complement", "district"]);
  return destination && rest && { ...destination, ...rest };
}

/**
 * Confere formato e tamanho antes de a API ser chamada. As regras de cada campo
 * ficam com ela. Null quando não serve.
 */
export function parseOrderInput(value: unknown): OrderInput | null {
  if (!isFields(value)) return null;
  const { idempotencyKey, deliveryOptionId, deliveryPriceCents } = value;
  if (typeof idempotencyKey !== "string" || !KEY.test(idempotencyKey)) {
    return null;
  }
  if (typeof deliveryOptionId !== "string" || deliveryOptionId === "") {
    return null;
  }
  if (deliveryOptionId.length > OPTION_ID_MAX_LENGTH) return null;
  if (deliveryPriceCents !== null && !isPrice(deliveryPriceCents)) return null;
  const items = parsePricedItems(value.items);
  const customer = pick(value.customer, ["name", "email", "phone", "document"]);
  const text = pick(value, ["note"]);
  if (!items || !customer || !text) return null;
  const address = value.address === null ? null : parseAddress(value.address);
  if (address === null && value.address !== null) return null;
  return {
    idempotencyKey,
    items,
    customer,
    deliveryOptionId,
    deliveryPriceCents,
    address,
    note: text.note,
  };
}
