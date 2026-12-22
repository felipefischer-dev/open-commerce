import type { CatalogProduct, CatalogVariant } from "./types";

/** A do endereço; sem ela, a primeira que dá para comprar. */
export function selectVariant(
  variants: readonly CatalogVariant[],
  id: string | null,
): CatalogVariant | undefined {
  return (
    variants.find((variant) => variant.id === id) ??
    variants.find((variant) => variant.available) ??
    variants[0]
  );
}

/** A variação que troca só uma opção da atual. */
function withOption(
  variants: readonly CatalogVariant[],
  current: CatalogVariant,
  optionIndex: number,
  value: string,
): CatalogVariant | undefined {
  return variants.find((variant) =>
    variant.optionValues.every((other, index) =>
      index === optionIndex
        ? other === value
        : other === current.optionValues[index],
    ),
  );
}

function sharedOptions(a: CatalogVariant, b: CatalogVariant): number {
  return a.optionValues.filter(
    (value, index) => value === b.optionValues[index],
  ).length;
}

/**
 * Para onde leva um valor: a troca só dele, se dá para comprar; senão, a
 * variação à venda com esse valor mais parecida com a atual. Indisponível só
 * quando o valor não está à venda em nenhuma combinação.
 */
export function optionTarget(
  variants: readonly CatalogVariant[],
  current: CatalogVariant,
  optionIndex: number,
  value: string,
): CatalogVariant | undefined {
  const swap = withOption(variants, current, optionIndex, value);
  if (swap?.available) return swap;
  const [closest] = variants
    .filter(
      (variant) =>
        variant.available && variant.optionValues[optionIndex] === value,
    )
    .sort((a, b) => sharedOptions(b, current) - sharedOptions(a, current));
  return closest ?? swap;
}

/** "Cor: Azul, Tamanho: P". Vazio em produto sem opções. */
export function describeVariant(
  product: Pick<CatalogProduct, "options">,
  variant: CatalogVariant,
): string {
  return product.options
    .map(({ name }, index) => `${name}: ${variant.optionValues[index]}`)
    .join(", ");
}
