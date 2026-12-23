import { STORE_ADDRESS_MAX_LENGTH } from "@open-commerce/shared";
import { SwitchRow } from "@/components/delivery/switch-row";
import { FormField, TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { DeliveryFormApi } from "@/hooks/use-delivery-form";
import {
  type DeliveryFormState,
  FIELD,
  INSTRUCTIONS_MAX_LENGTH,
} from "@/lib/delivery-form";

export function PickupSection({ form }: { form: DeliveryFormApi }) {
  const { pickup } = form.state;

  function change(changes: Partial<DeliveryFormState["pickup"]>): void {
    form.update((current) => ({
      ...current,
      pickup: { ...current.pickup, ...changes },
    }));
  }

  return (
    <FormSection
      title="Retirada"
      description="Quem compra busca o pedido, sem pagar entrega."
    >
      <SwitchRow
        label="Oferecer retirada"
        checked={pickup.enabled}
        onChange={(enabled) => change({ enabled })}
      />
      <FormField
        label="Endereço de retirada"
        autoComplete="off"
        maxLength={STORE_ADDRESS_MAX_LENGTH}
        value={pickup.address}
        onChange={(event) => change({ address: event.target.value })}
        {...form.field(FIELD.pickupAddress)}
      />
      <TextareaField
        label="Instruções de retirada"
        hint="Opcional. Horário, ponto de referência e quem procurar."
        className="min-h-20"
        maxLength={INSTRUCTIONS_MAX_LENGTH}
        value={pickup.instructions}
        onChange={(event) => change({ instructions: event.target.value })}
        {...form.field(FIELD.pickupInstructions)}
      />
      <FormField
        label="Prazo em dias"
        hint="Depois de o produto ficar pronto. Use 0 para o mesmo dia."
        inputMode="numeric"
        autoComplete="off"
        className="max-w-32"
        value={pickup.days}
        onChange={(event) => change({ days: event.target.value })}
        {...form.field(FIELD.pickupDays)}
      />
    </FormSection>
  );
}
