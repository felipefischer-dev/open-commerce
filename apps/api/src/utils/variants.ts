interface OptionValues {
  values: readonly string[];
}

/** Quantas combinações as opções geram, sem montar a lista. */
export function countCombinations(options: readonly OptionValues[]): number {
  return options.reduce((total, option) => total * option.values.length, 1);
}

/** Todas as combinações, um valor por opção. Sem opções, uma combinação vazia. */
export function listCombinations(options: readonly OptionValues[]): string[][] {
  return options.reduce<string[][]>(
    (combinations, option) =>
      combinations.flatMap((combination) =>
        option.values.map((value) => [...combination, value]),
      ),
    [[]],
  );
}

/** Identifica uma combinação sem confundir valores que contêm separadores. */
export function combinationKey(optionValues: readonly string[]): string {
  return JSON.stringify(optionValues);
}

/** As variações cobrem cada combinação exatamente uma vez, em qualquer ordem. */
export function matchesCombinations(
  options: readonly OptionValues[],
  variants: readonly { optionValues: readonly string[] }[],
): boolean {
  if (variants.length !== countCombinations(options)) return false;
  const received = new Set(
    variants.map((variant) => combinationKey(variant.optionValues)),
  );
  return listCombinations(options).every((combination) =>
    received.has(combinationKey(combination)),
  );
}

export interface PriceRange {
  minPriceCents: number;
  maxPriceCents: number;
}

/** Menor e maior preço entre as variações ativas, ou o do produto, se nenhuma. */
export function activePriceRange(product: {
  priceCents: number;
  variants: readonly { priceCents: number | null; active: boolean }[];
}): PriceRange {
  const active = product.variants.filter((variant) => variant.active);
  const prices =
    active.length > 0
      ? active.map((variant) => variant.priceCents ?? product.priceCents)
      : [product.priceCents];
  return {
    minPriceCents: Math.min(...prices),
    maxPriceCents: Math.max(...prices),
  };
}
