import {
  PRODUCT_AVAILABILITY_LABELS,
  PRODUCT_MAX_VARIANTS,
  ProductAvailability,
} from "@open-commerce/shared";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/products/form-section";
import { RadioCards } from "@/components/products/radio-cards";
import { VariantList } from "@/components/products/variant-list";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { patchVariant, setAvailability, variantKey } from "@/lib/product-form";
import { combinationCount, FIELD } from "@/lib/product-validation";

const CHOICES = [
  {
    value: ProductAvailability.IN_STOCK,
    label: PRODUCT_AVAILABILITY_LABELS[ProductAvailability.IN_STOCK],
    description: "Já está pronto. Vende até acabar o estoque.",
  },
  {
    value: ProductAvailability.MADE_TO_ORDER,
    label: PRODUCT_AVAILABILITY_LABELS[ProductAvailability.MADE_TO_ORDER],
    description: "Você produz depois da compra, sem contar estoque.",
  },
];

export function SalesSection({ form }: { form: ProductFormApi }) {
  const { state, update } = form;
  const inStock = state.availability === ProductAvailability.IN_STOCK;
  const [single] = state.variants;
  const tooMany = combinationCount(state.options) > PRODUCT_MAX_VARIANTS;

  return (
    <FormSection title="Venda e estoque">
      <RadioCards
        legend="Forma de venda"
        choices={CHOICES}
        value={state.availability}
        onChange={(availability) =>
          update((current) => setAvailability(current, availability))
        }
      />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        {inStock && state.options.length === 0 && single ? (
          <FormField
            label="Estoque"
            inputMode="numeric"
            autoComplete="off"
            value={single.stock}
            onChange={(event) => {
              const stock = event.target.value;
              update((current) =>
                patchVariant(current, variantKey(single), { stock }),
              );
            }}
            {...form.field(FIELD.variantStock(variantKey(single)))}
          />
        ) : null}
        <FormField
          label={
            inStock
              ? "Prazo para preparar o envio (dias)"
              : "Prazo de produção (dias)"
          }
          hint={inStock ? "Use 0 se envia no mesmo dia." : undefined}
          inputMode="numeric"
          autoComplete="off"
          value={state.productionDays}
          onChange={(event) => {
            const productionDays = event.target.value;
            update((current) => ({ ...current, productionDays }));
          }}
          {...form.field(FIELD.productionDays)}
        />
      </div>
      {tooMany ? (
        <p className="text-sm text-muted-foreground">
          As combinações aparecem aqui quando forem no máximo{" "}
          {PRODUCT_MAX_VARIANTS}.
        </p>
      ) : state.options.some((option) => option.values.length > 0) ? (
        <VariantList form={form} />
      ) : state.options.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          Adicione os valores em Cores e tamanhos para definir cada combinação.
        </p>
      ) : null}
    </FormSection>
  );
}
