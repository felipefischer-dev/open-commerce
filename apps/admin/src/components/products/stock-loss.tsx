import {
  type OptionState,
  type VariantState,
  variantKey,
  variantLabel,
} from "@/lib/product-form";

const MAX_LISTED = 5;

/** O que some junto com um valor ou uma opção. */
export function StockLoss({
  options,
  lost,
}: {
  options: OptionState[];
  lost: VariantState[];
}) {
  const hidden = lost.length - MAX_LISTED;
  return (
    <>
      <p>O estoque destas combinações será perdido quando você salvar:</p>
      <ul className="list-disc pl-5 text-foreground">
        {lost.slice(0, MAX_LISTED).map((variant) => (
          <li key={variantKey(variant)}>
            {variantLabel(options, variant)}: {variant.stock.trim()} em estoque
            {variant.price.trim()
              ? `, preço próprio ${variant.price.trim()}`
              : ""}
          </li>
        ))}
        {hidden > 0 ? (
          <li>
            e mais {hidden} {hidden === 1 ? "combinação" : "combinações"}
          </li>
        ) : null}
      </ul>
    </>
  );
}
