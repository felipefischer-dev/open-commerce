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
export function withOption(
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

/** "Cor: Azul, Tamanho: P". Vazio em produto sem opções. */
export function describeVariant(
  product: Pick<CatalogProduct, "options">,
  variant: CatalogVariant,
): string {
  return product.options
    .map(({ name }, index) => `${name}: ${variant.optionValues[index]}`)
    .join(", ");
}
