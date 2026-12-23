import { Link } from "react-router";
import type { CatalogProduct, CatalogVariant } from "@/lib/types";
import { cn } from "@/lib/utils";
import { optionTarget } from "@/lib/variants";

/**
 * Cada valor é um link para a própria variação: funciona sem JavaScript, e o
 * endereço copiado abre na mesma escolha.
 */
export function OptionPicker({
  product,
  selected,
}: {
  product: CatalogProduct;
  selected: CatalogVariant;
}) {
  return product.options.map((option, optionIndex) => (
    <fieldset key={option.name} className="min-w-0">
      <legend className="font-medium wrap-anywhere">{option.name}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {option.values.map((value) => {
          const target = optionTarget(
            product.variants,
            selected,
            optionIndex,
            value,
          );
          if (!target) return null;
          const isSelected = selected.optionValues[optionIndex] === value;
          return (
            <Link
              key={value}
              to={{ search: `?variacao=${target.id}` }}
              replace
              preventScrollReset
              aria-current={isSelected ? "true" : undefined}
              className={cn(
                "inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-input bg-card px-4 py-2 wrap-anywhere",
                isSelected &&
                  "border-primary-border font-semibold ring-2 ring-primary-border",
                !target.available &&
                  "border-dashed text-muted-foreground line-through",
              )}
            >
              {value}
              {target.available ? null : (
                <span className="sr-only"> (indisponível)</span>
              )}
            </Link>
          );
        })}
      </div>
    </fieldset>
  ));
}
