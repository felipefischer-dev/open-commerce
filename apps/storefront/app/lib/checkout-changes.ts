import {
  CartItemStatus,
  DeliveryMethod,
  formatCents,
} from "@open-commerce/shared";
import { deliveryName, deliveryPrice } from "./delivery-texts";
import type { CheckoutQuote, DeliveryOption, QuotedItem } from "./types";

/** "Caneca (Cor: Azul)". */
function itemName({ name, variantLabel }: QuotedItem): string {
  return variantLabel === "" ? name : `${name} (${variantLabel})`;
}

/** O que mudou de preço desde que a página abriu. */
export function priceChanges(
  first: CheckoutQuote,
  current: CheckoutQuote,
): string[] {
  const before = new Map(
    first.items.map((item) => [item.variantId, item] as const),
  );
  return current.items.flatMap((item) => {
    const old = before.get(item.variantId);
    if (!old || old.unitPriceCents === item.unitPriceCents) return [];
    // Item com problema vem com preço zero: não é mudança de preço.
    if (old.status !== CartItemStatus.OK || item.status !== CartItemStatus.OK) {
      return [];
    }
    return [
      `${itemName(item)}: de ${formatCents(old.unitPriceCents)} para ${formatCents(item.unitPriceCents)} cada.`,
    ];
  });
}

/** A escolhida, com o preço de agora. Null: não foi escolhida ou não existe mais. */
export function currentOption(
  chosen: DeliveryOption | null,
  quote: CheckoutQuote,
): DeliveryOption | null {
  return quote.deliveryOptions.find(({ id }) => id === chosen?.id) ?? null;
}

/** Diz o que houve com a entrega escolhida. Null quando ela continua igual. */
export function optionChange(
  chosen: DeliveryOption | null,
  quote: CheckoutQuote,
): string | null {
  if (!chosen) return null;
  const current = currentOption(chosen, quote);
  const name = deliveryName(chosen);
  if (!current) {
    return quote.carrierFailed && chosen.method === DeliveryMethod.CARRIER
      ? `Não deu para calcular agora a entrega que você escolheu, ${name}. Tente de novo ou escolha outra.`
      : `A entrega que você escolheu, ${name}, não está mais disponível. Escolha outra.`;
  }
  return current.priceCents === chosen.priceCents
    ? null
    : `A entrega que você escolheu, ${name}, mudou de ${deliveryPrice(chosen)} para ${deliveryPrice(current)}.`;
}

/** Uma opção só, já com o endereço: não há o que escolher. */
export function onlyOption(
  quote: CheckoutQuote,
  hasDestination: boolean,
): DeliveryOption | null {
  const [only, ...others] = quote.deliveryOptions;
  if (!only || others.length > 0) return null;
  // Sem o CEP ou com o frete falhando, pode haver outra que não apareceu.
  return hasDestination && !quote.carrierFailed ? only : null;
}
