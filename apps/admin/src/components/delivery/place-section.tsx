import { BRAZILIAN_STATES } from "@open-commerce/shared";
import { FormField, SelectField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { DeliveryFormApi } from "@/hooks/use-delivery-form";
import { CITY_MAX_LENGTH, FIELD } from "@/lib/delivery-form";

export function PlaceSection({ form }: { form: DeliveryFormApi }) {
  const { state, update } = form;
  return (
    <FormSection
      title="Onde o motoboy atende"
      description="As entregas por motoboy e as combinadas só aparecem para endereços desta cidade."
    >
      <div className="grid items-start gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <FormField
          label="Cidade"
          autoComplete="off"
          maxLength={CITY_MAX_LENGTH}
          value={state.city}
          onChange={(event) => {
            const city = event.target.value;
            update((current) => ({ ...current, city }));
          }}
          {...form.field(FIELD.city)}
        />
        <SelectField
          label="Estado"
          value={state.state}
          onChange={(event) => {
            const uf = event.target.value;
            update((current) => ({ ...current, state: uf }));
          }}
          {...form.field(FIELD.state)}
        >
          <option value="">Escolha</option>
          {BRAZILIAN_STATES.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </SelectField>
      </div>
    </FormSection>
  );
}
