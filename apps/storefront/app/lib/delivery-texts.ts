import {
  DELIVERY_METHOD_LABELS,
  DeliveryMethod,
  formatCents,
} from "@open-commerce/shared";
import { days } from "./product-texts";
import type { DeliveryOption } from "./types";

const TO_AGREE = "A combinar com a loja";

/** A faixa do motoboy só tem o nome da região, como "Centro". */
export function deliveryName({
  method,
  name,
}: Pick<DeliveryOption, "method" | "name">): string {
  return method === DeliveryMethod.COURIER
    ? `${DELIVERY_METHOD_LABELS[method]}: ${name}`
    : name;
}

export function deliveryPrice({
  priceCents,
}: Pick<DeliveryOption, "priceCents">): string {
  if (priceCents === null) return TO_AGREE;
  return priceCents === 0 ? "Grátis" : formatCents(priceCents);
}

/**
 * Produção e entrega em um prazo só, contado do pagamento. Na transportadora são
 * dois: o dela conta só dias úteis, a partir do envio.
 */
export function deliveryDeadline(
  option: Pick<DeliveryOption, "method" | "days">,
  productionDays: number,
): string {
  if (option.days === null) {
    return productionDays === 0
      ? "Prazo a combinar com a loja."
      : `Fica pronto em até ${days(productionDays)} depois do pagamento. A entrega é combinada com a loja.`;
  }
  if (option.method === DeliveryMethod.CARRIER) {
    const arrival =
      option.days === 0
        ? "Chega no dia do envio."
        : `Chega em até ${option.days} ${option.days === 1 ? "dia útil" : "dias úteis"} depois do envio.`;
    return productionDays === 0
      ? arrival
      : `Envio em até ${days(productionDays)} depois do pagamento. ${arrival}`;
  }
  const verb =
    option.method === DeliveryMethod.PICKUP ? "Pronto para retirar" : "Chega";
  const total = productionDays + option.days;
  return total === 0
    ? `${verb} no dia do pagamento.`
    : `${verb} em até ${days(total)} depois do pagamento.`;
}

/** Toda entrega possível é paga à parte, direto para a loja. */
export function isAllArranged(options: readonly DeliveryOption[]): boolean {
  return (
    options.length > 0 && options.every(({ priceCents }) => priceCents === null)
  );
}

/** A linha "Entrega" do resumo. A escolha é feita ao finalizar. */
export function deliverySummary(options: readonly DeliveryOption[]): string {
  const shipped = options.filter(
    ({ method }) => method !== DeliveryMethod.PICKUP,
  );
  if (shipped.length === 0) {
    return options.length > 0 ? "Só retirada na loja" : "Sem entrega neste CEP";
  }
  const prices = shipped
    .map(({ priceCents }) => priceCents)
    .filter((price) => price !== null);
  if (prices.length === 0) return TO_AGREE;
  const lowest = Math.min(...prices);
  const price = deliveryPrice({ priceCents: lowest });
  if (shipped.length === 1) return price;
  return lowest === 0 ? "Com opção grátis" : `A partir de ${price}`;
}
