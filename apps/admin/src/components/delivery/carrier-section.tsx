import { Link } from "react-router";
import { SwitchRow } from "@/components/delivery/switch-row";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { DeliveryFormApi } from "@/hooks/use-delivery-form";
import {
  type DeliveryFormState,
  FIELD,
  tidyPostalCode,
} from "@/lib/delivery-form";
import { FREIGHT_OFF, FREIGHT_SANDBOX } from "@/lib/setup";
import type { Integrations } from "@/lib/types";

export function CarrierSection({
  form,
  integrations,
}: {
  form: DeliveryFormApi;
  /** `undefined` sem saber o que está configurado: nenhum aviso aparece. */
  integrations: Integrations | undefined;
}) {
  const { carrier } = form.state;

  function change(changes: Partial<DeliveryFormState["carrier"]>): void {
    form.update((current) => ({
      ...current,
      carrier: { ...current.carrier, ...changes },
    }));
  }

  const warning =
    integrations?.freight === false
      ? `${FREIGHT_OFF} Dá para preencher e salvar mesmo assim.`
      : integrations?.freightSandbox
        ? FREIGHT_SANDBOX
        : null;

  return (
    <FormSection
      title="Transportadora"
      description={
        <>
          Os preços vêm do Melhor Envio, e ela só aparece quando todos os
          produtos do carrinho têm peso e medidas da embalagem.
          <Link
            to="/produtos"
            className="flex min-h-11 w-fit items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Conferir os produtos
          </Link>
        </>
      }
    >
      <SwitchRow
        label="Oferecer transportadora"
        checked={carrier.enabled}
        onChange={(enabled) => change({ enabled })}
      />
      {warning ? (
        <p className="rounded-md border border-input bg-card p-4 text-sm">
          {warning}
        </p>
      ) : null}
      <FormField
        label="CEP de origem"
        hint="De onde os pacotes saem. Ex.: 80000-000."
        inputMode="numeric"
        autoComplete="off"
        className="max-w-40"
        maxLength={24}
        value={carrier.originPostalCode}
        onChange={(event) => change({ originPostalCode: event.target.value })}
        {...form.field(FIELD.carrierPostalCode, () =>
          form.update((current) => ({
            ...current,
            carrier: {
              ...current.carrier,
              originPostalCode: tidyPostalCode(
                current.carrier.originPostalCode,
              ),
            },
          })),
        )}
      />
    </FormSection>
  );
}
