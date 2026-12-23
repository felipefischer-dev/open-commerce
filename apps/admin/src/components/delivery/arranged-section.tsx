import { Link } from "react-router";
import { SwitchRow } from "@/components/delivery/switch-row";
import { TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { DeliveryFormApi } from "@/hooks/use-delivery-form";
import {
  type DeliveryFormState,
  FIELD,
  INSTRUCTIONS_MAX_LENGTH,
} from "@/lib/delivery-form";

export function ArrangedSection({
  form,
  missingWhatsapp,
}: {
  form: DeliveryFormApi;
  missingWhatsapp: boolean;
}) {
  const { courierArranged } = form.state;

  function change(
    changes: Partial<DeliveryFormState["courierArranged"]>,
  ): void {
    form.update((current) => ({
      ...current,
      courierArranged: { ...current.courierArranged, ...changes },
    }));
  }

  return (
    <FormSection
      title="Entrega combinada pelo WhatsApp"
      description="Quem compra paga os produtos no site e acerta o horário e o valor da entrega com você."
    >
      <SwitchRow
        label="Oferecer entrega combinada"
        checked={courierArranged.enabled}
        onChange={(enabled) => change({ enabled })}
      />
      {missingWhatsapp ? (
        <p className="rounded-md border border-input bg-card p-4 text-sm">
          A loja está sem WhatsApp, então esta opção não aparece para quem
          compra.{" "}
          <Link
            to="/loja"
            className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Informar o WhatsApp em Loja
          </Link>
        </p>
      ) : null}
      <TextareaField
        label="Instruções"
        hint="Opcional. Ex.: Chamamos você no WhatsApp em até um dia útil."
        className="min-h-20"
        maxLength={INSTRUCTIONS_MAX_LENGTH}
        value={courierArranged.instructions}
        onChange={(event) => change({ instructions: event.target.value })}
        {...form.field(FIELD.arrangedInstructions)}
      />
    </FormSection>
  );
}
