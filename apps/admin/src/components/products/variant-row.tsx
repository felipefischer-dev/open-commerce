import { memo } from "react";
import { FormField } from "@/components/form-field";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { tidyPrice } from "@/lib/numbers";
import {
  patchVariant,
  type VariantState,
  variantKey,
} from "@/lib/product-form";
import { FIELD } from "@/lib/product-validation";
import { cn } from "@/lib/utils";

/** São até 100 linhas: com `memo`, digitar em um campo só refaz a linha dele. */
export const VariantRow = memo(function VariantRow({
  variant,
  label,
  productPrice,
  inStock,
  columns,
  stockError,
  priceError,
  update,
  touch,
}: Pick<ProductFormApi, "update" | "touch"> & {
  variant: VariantState;
  label: string;
  productPrice: string;
  inStock: boolean;
  columns: string;
  stockError: string | undefined;
  priceError: string | undefined;
}) {
  const key = variantKey(variant);
  const stockField = FIELD.variantStock(key);
  const priceField = FIELD.variantPrice(key);
  const suffix = <span className="sr-only"> de {label}</span>;

  function patch(change: Parameters<typeof patchVariant>[2]): void {
    update((current) => patchVariant(current, key, change));
  }

  return (
    <fieldset
      className={cn(
        "grid min-w-0 grid-cols-2 items-start gap-x-4 gap-y-3 p-4 sm:py-3",
        columns,
      )}
    >
      <legend className="sr-only">{label}</legend>
      <p
        aria-hidden
        className={cn(
          "col-span-2 font-medium wrap-anywhere sm:col-span-1 sm:pt-2.5",
          !variant.active && "text-muted-foreground line-through",
        )}
      >
        {label}
      </p>
      {inStock ? (
        <FormField
          label={<span>Estoque{suffix}</span>}
          labelClassName="sm:sr-only"
          inputMode="numeric"
          autoComplete="off"
          value={variant.stock}
          onChange={(event) => patch({ stock: event.target.value })}
          data-field={stockField}
          error={stockError}
          onBlur={() => touch(stockField)}
        />
      ) : null}
      <FormField
        label={<span>Preço próprio{suffix}</span>}
        labelClassName="sm:sr-only"
        inputMode="decimal"
        autoComplete="off"
        placeholder={productPrice}
        value={variant.price}
        onChange={(event) => patch({ price: event.target.value })}
        data-field={priceField}
        error={priceError}
        onBlur={() => {
          touch(priceField);
          update((current) => {
            const now = current.variants.find(
              (item) => variantKey(item) === key,
            );
            return now
              ? patchVariant(current, key, { price: tidyPrice(now.price) })
              : current;
          });
        }}
      />
      <label
        className={cn(
          "flex min-h-11 w-fit cursor-pointer items-center gap-3 pr-2",
          inStock ? "col-span-2 sm:col-span-1" : "self-end sm:self-auto",
        )}
      >
        <input
          type="checkbox"
          checked={variant.active}
          onChange={(event) => patch({ active: event.target.checked })}
          className="size-5 shrink-0 rounded-sm accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
        <span className="font-medium sm:sr-only">À venda{suffix}</span>
      </label>
    </fieldset>
  );
});
