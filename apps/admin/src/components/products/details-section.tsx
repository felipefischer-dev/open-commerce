import { FormField, TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/products/form-section";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { tidyPrice } from "@/lib/numbers";
import { DESCRIPTION_MAX_LENGTH, NAME_MAX_LENGTH } from "@/lib/product-limits";
import { FIELD } from "@/lib/product-validation";

export function DetailsSection({ form }: { form: ProductFormApi }) {
  const { state, update } = form;
  const price = form.field(FIELD.price);

  return (
    <FormSection title="Dados">
      <FormField
        label="Nome"
        autoComplete="off"
        maxLength={NAME_MAX_LENGTH}
        value={state.name}
        onChange={(event) => {
          const name = event.target.value;
          update((current) => ({ ...current, name }));
        }}
        {...form.field(FIELD.name)}
      />
      <TextareaField
        label="Descrição"
        hint="Material, medidas e cuidados ajudam quem está comprando."
        maxLength={DESCRIPTION_MAX_LENGTH}
        value={state.description}
        onChange={(event) => {
          const description = event.target.value;
          update((current) => ({ ...current, description }));
        }}
        {...form.field(FIELD.description)}
      />
      <div className="sm:max-w-48">
        <FormField
          label="Preço"
          inputMode="decimal"
          autoComplete="off"
          placeholder="R$ 0,00"
          value={state.price}
          onChange={(event) => {
            const text = event.target.value;
            update((current) => ({ ...current, price: text }));
          }}
          {...price}
          onBlur={() => {
            price.onBlur();
            update((current) => ({
              ...current,
              price: tidyPrice(current.price),
            }));
          }}
        />
      </div>
    </FormSection>
  );
}
