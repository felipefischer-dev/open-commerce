import { ProductAvailability } from "@open-commerce/shared";
import { FieldError } from "@/components/field-error";
import { StockForAll } from "@/components/products/stock-for-all";
import { VariantRow } from "@/components/products/variant-row";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { tidyPrice } from "@/lib/numbers";
import { hasBulkStock, variantKey, variantLabel } from "@/lib/product-form";
import { FIELD } from "@/lib/product-validation";
import { cn } from "@/lib/utils";

const WITH_STOCK = "sm:grid-cols-[minmax(0,1fr)_7rem_9rem_6rem]";
const WITHOUT_STOCK = "sm:grid-cols-[minmax(0,1fr)_9rem_6rem]";

export function VariantList({ form }: { form: ProductFormApi }) {
  const { options, variants, availability, price } = form.state;
  const productPrice = tidyPrice(price);
  const inStock = availability === ProductAvailability.IN_STOCK;
  const columns = inStock ? WITH_STOCK : WITHOUT_STOCK;
  const error = form.errorFor(FIELD.variants);

  return (
    <div className="space-y-3">
      {hasBulkStock(form.state) ? <StockForAll form={form} /> : null}
      <div
        data-field={FIELD.variants}
        tabIndex={-1}
        role={error ? "alert" : undefined}
        className="outline-none"
      >
        <FieldError message={error} />
      </div>
      <div className="rounded-lg border bg-card">
        <div
          aria-hidden
          className={cn(
            "hidden gap-4 border-b px-4 py-2 text-sm font-medium sm:grid",
            columns,
          )}
        >
          <span>Combinação</span>
          {inStock ? <span>Estoque</span> : null}
          <span>Preço próprio</span>
          <span>À venda</span>
        </div>
        <ul className="divide-y">
          {variants.map((variant) => {
            const key = variantKey(variant);
            return (
              <li key={key}>
                <VariantRow
                  variant={variant}
                  label={variantLabel(options, variant)}
                  productPrice={productPrice}
                  inStock={inStock}
                  columns={columns}
                  stockError={form.errorFor(FIELD.variantStock(key))}
                  priceError={form.errorFor(FIELD.variantPrice(key))}
                  update={form.update}
                  touch={form.touch}
                />
              </li>
            );
          })}
        </ul>
      </div>
      <p className="text-sm text-muted-foreground">
        Sem preço próprio, vale o preço do produto.
      </p>
    </div>
  );
}
