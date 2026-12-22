import { formatCents, ProductAvailability } from "@open-commerce/shared";
import type { CatalogItem, CatalogProduct, CatalogVariant } from "./types";
import { describeVariant } from "./variants";

export function priceLabel({
  minPriceCents,
  maxPriceCents,
}: Pick<CatalogItem, "minPriceCents" | "maxPriceCents">): string {
  const price = formatCents(minPriceCents);
  return minPriceCents === maxPriceCents ? price : `A partir de ${price}`;
}

function days(count: number): string {
  return count === 1 ? "1 dia" : `${count} dias`;
}

/** Quando o produto fica pronto. A entrega ainda não entra na conta. */
export function deadlineLabel({
  availability,
  productionDays,
}: Pick<CatalogProduct, "availability" | "productionDays">): string {
  if (availability === ProductAvailability.MADE_TO_ORDER) {
    return `Feito sob encomenda. Fica pronto em até ${days(productionDays)}.`;
  }
  return productionDays === 0
    ? "Pronta entrega, com envio no mesmo dia."
    : `Pronta entrega, com envio em até ${days(productionDays)}.`;
}

/** Mensagem que a pessoa manda para a loja, já com o que ela escolheu. */
export function orderMessage(
  product: CatalogProduct,
  variant: CatalogVariant,
): string {
  const choice = describeVariant(product, variant);
  const item = choice ? `${product.name} (${choice})` : product.name;
  return variant.available
    ? `Olá! Quero pedir: ${item}, ${formatCents(variant.priceCents)}.`
    : `Olá! Quando volta a ter: ${item}?`;
}

/** Começo da descrição, sem partir um emoji ao meio. */
export function summary(description: string): string {
  return [...description].slice(0, 160).join("");
}
