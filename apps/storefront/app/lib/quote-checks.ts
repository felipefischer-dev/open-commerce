import { CartItemStatus } from "@open-commerce/shared";
import type { CartItem, CheckoutQuote, Destination } from "./types";

/**
 * A transportadora só é consultada para itens sem problema. Sem nenhum, a lista
 * de entregas não quer dizer que a loja não entrega: ela não foi calculada.
 */
export function isCalculated({ items }: Pick<CheckoutQuote, "items">): boolean {
  return items.some(({ status }) => status === CartItemStatus.OK);
}

/** O orçamento tem este item, e na quantidade de agora. */
export function isQuoted(
  { variantId, quantity }: CartItem,
  quote: Pick<CheckoutQuote, "items"> | null,
): boolean {
  return (
    quote?.items.some(
      (item) => item.variantId === variantId && item.quantity === quantity,
    ) ?? false
  );
}

/** O orçamento é deste carrinho, sem item a mais nem a menos. */
export function matchesCart(
  cart: readonly CartItem[],
  quote: Pick<CheckoutQuote, "items">,
): boolean {
  return (
    cart.length === quote.items.length &&
    cart.every((item) => isQuoted(item, quote))
  );
}

export function sameDestination(
  one: Destination | null,
  other: Destination | null,
): boolean {
  return (
    one?.postalCode === other?.postalCode &&
    one?.city === other?.city &&
    one?.state === other?.state
  );
}
