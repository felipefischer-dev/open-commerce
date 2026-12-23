import { CART_MAX_ITEMS, CART_MAX_QUANTITY } from "@open-commerce/shared";
import type { CartItem } from "./types";

export type Cart = readonly CartItem[];

/** O carrinho depois da mudança e, se algo não coube, o aviso para a tela. */
export interface CartChange {
  cart: Cart;
  notice: string | null;
}

export const EMPTY_CART: Cart = [];
/** Com folga para 30 itens com os maiores endereços que a API aceita. */
export const CART_MAX_LENGTH = 16_384;
export const QUANTITY_LIMIT = `O máximo é ${CART_MAX_QUANTITY} unidades de cada item.`;
export const ITEMS_LIMIT = `O carrinho aceita até ${CART_MAX_ITEMS} itens diferentes. Remova um para adicionar outro.`;

const SLUG_MAX_LENGTH = 200;
const VARIANT_ID = /^[0-9a-f]{24}$/;

export function quantityOf(cart: Cart, variantId: string): number {
  return cart.find((item) => item.variantId === variantId)?.quantity ?? 0;
}

export function countUnits(cart: Cart): number {
  return cart.reduce((total, { quantity }) => total + quantity, 0);
}

/** Fora de 1 a 99, fica no limite mais próximo. */
export function setQuantity(
  cart: Cart,
  variantId: string,
  quantity: number,
): CartChange {
  const allowed = Math.min(CART_MAX_QUANTITY, Math.max(1, quantity));
  return {
    cart: cart.map((item) =>
      item.variantId === variantId ? { ...item, quantity: allowed } : item,
    ),
    notice: quantity > CART_MAX_QUANTITY ? QUANTITY_LIMIT : null,
  };
}

/** Item que já está no carrinho soma; o novo entra em `position`, ou no fim. */
export function addItem(
  cart: Cart,
  item: CartItem,
  position = cart.length,
): CartChange {
  const current = quantityOf(cart, item.variantId);
  if (current > 0) {
    return setQuantity(cart, item.variantId, current + item.quantity);
  }
  if (cart.length >= CART_MAX_ITEMS) return { cart, notice: ITEMS_LIMIT };
  return { cart: cart.toSpliced(position, 0, item), notice: null };
}

export function removeItem(cart: Cart, variantId: string): CartChange {
  return {
    cart: cart.filter((item) => item.variantId !== variantId),
    notice: null,
  };
}

function parseItem(value: unknown): CartItem | null {
  if (typeof value !== "object" || value === null) return null;
  if (!("slug" in value && "variantId" in value && "quantity" in value)) {
    return null;
  }
  const { slug, variantId, quantity } = value;
  if (typeof slug !== "string" || slug === "") return null;
  if (slug.length > SLUG_MAX_LENGTH) return null;
  if (typeof variantId !== "string" || !VARIANT_ID.test(variantId)) return null;
  if (typeof quantity !== "number" || !Number.isInteger(quantity)) return null;
  if (quantity < 1 || quantity > CART_MAX_QUANTITY) return null;
  // Só os três campos: o que mais vier não é guardado nem repassado.
  return { slug, variantId, quantity };
}

/** Null quando algum item não serve, repete ou passa do limite. */
export function parseItems(value: unknown): CartItem[] | null {
  if (!Array.isArray(value) || value.length > CART_MAX_ITEMS) return null;
  const items = value.map(parseItem).filter((item) => item !== null);
  const ids = new Set(items.map(({ variantId }) => variantId));
  return ids.size === value.length ? items : null;
}

/** Texto guardado no navegador. O que não serve vira carrinho vazio. */
export function parseCart(text: string): Cart {
  if (text.length > CART_MAX_LENGTH) return EMPTY_CART;
  try {
    return parseItems(JSON.parse(text)) ?? EMPTY_CART;
  } catch {
    return EMPTY_CART;
  }
}
