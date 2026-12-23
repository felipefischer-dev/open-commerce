import {
  formatCents,
  PRODUCT_AVAILABILITY_LABELS,
  ProductAvailability,
} from "@open-commerce/shared";
import type {
  CatalogItem,
  CatalogProduct,
  CatalogVariant,
  ProductSpec,
} from "./types";
import { describeVariant } from "./variants";

export function priceLabel({
  minPriceCents,
  maxPriceCents,
}: Pick<CatalogItem, "minPriceCents" | "maxPriceCents">): string {
  const price = formatCents(minPriceCents);
  return minPriceCents === maxPriceCents ? price : `A partir de ${price}`;
}

export function days(count: number): string {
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

/** O mesmo prazo, curto, para a ficha na lista. */
export function deadlineShort({
  availability,
  productionDays,
  soldOut,
}: Pick<CatalogItem, "availability" | "productionDays" | "soldOut">): string {
  if (soldOut) return "Esgotado";
  if (availability === ProductAvailability.MADE_TO_ORDER) {
    return `Sob encomenda, até ${days(productionDays)}`;
  }
  return productionDays === 0
    ? "Pronta entrega, envio no mesmo dia"
    : `Pronta entrega, envio em até ${days(productionDays)}`;
}

/** Ficha na página inicial: o prazo é o calculado, e aparece uma vez só. */
export function homeSpecs(
  item: Pick<
    CatalogItem,
    "specs" | "availability" | "productionDays" | "soldOut"
  >,
): ProductSpec[] {
  return [
    ...item.specs.filter(({ name }) => name.trim().toLowerCase() !== "prazo"),
    { name: "Prazo", value: deadlineShort(item) },
  ];
}

/** Só o que muda a decisão ganha etiqueta sobre a foto. */
export function availabilityTag({
  availability,
  soldOut,
}: Pick<CatalogItem, "availability" | "soldOut">): string | null {
  if (soldOut) return "Esgotado";
  return availability === ProductAvailability.MADE_TO_ORDER
    ? PRODUCT_AVAILABILITY_LABELS[availability]
    : null;
}

/** "12 produtos". */
export function countLabel(total: number): string {
  return total === 1 ? "1 produto" : `${total} produtos`;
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

/** Com o carrinho ligado, o contato é para tirar dúvida. */
export function questionMessage(
  product: CatalogProduct,
  variant: CatalogVariant,
): string {
  const choice = describeVariant(product, variant);
  const item = choice ? `${product.name} (${choice})` : product.name;
  return `Olá! Tenho uma dúvida sobre: ${item}.`;
}

/** Começo da descrição, sem partir um emoji ao meio. */
export function summary(description: string): string {
  return [...description].slice(0, 160).join("");
}
