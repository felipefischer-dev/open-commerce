import {
  STORE_ADDRESS_MAX_LENGTH,
  STORE_EMAIL_MAX_LENGTH,
  STORE_RETURN_POLICY_MAX_LENGTH,
} from "@open-commerce/shared";
import { FormField, TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { StoreFormApi } from "@/hooks/use-store-form";
import { missingInfo, tidyDocument, tidyPhone } from "@/lib/store-form";

const listFormat = new Intl.ListFormat("pt-BR", { type: "conjunction" });

export function SellerSection({ form }: { form: StoreFormApi }) {
  const { state, change, update } = form;
  const missing = missingInfo(state);

  return (
    <FormSection
      title="Quem vende"
      description="Aparece no rodapé de todas as páginas. O que ficar em branco não aparece."
    >
      {missing.length > 0 ? (
        <p className="rounded-md border border-input bg-card p-4 text-sm">
          Falta informar: {listFormat.format(missing)}. Quem não conhece a loja
          procura isso antes de comprar.
        </p>
      ) : null}
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <FormField
          label="CPF ou CNPJ"
          autoComplete="off"
          maxLength={24}
          value={state.document}
          onChange={(event) => change({ document: event.target.value })}
          {...form.field("document", () =>
            update((current) => ({
              ...current,
              document: tidyDocument(current.document),
            })),
          )}
        />
        <FormField
          label="WhatsApp"
          hint="Recebe os pedidos feitos na página do produto."
          type="tel"
          autoComplete="off"
          maxLength={24}
          value={state.whatsapp}
          onChange={(event) => change({ whatsapp: event.target.value })}
          {...form.field("whatsapp", () =>
            update((current) => ({
              ...current,
              whatsapp: tidyPhone(current.whatsapp),
            })),
          )}
        />
      </div>
      <FormField
        label="E-mail"
        hint="Sem WhatsApp, os pedidos chegam por aqui."
        type="email"
        autoComplete="off"
        maxLength={STORE_EMAIL_MAX_LENGTH}
        value={state.email}
        onChange={(event) => change({ email: event.target.value })}
        {...form.field("email")}
      />
      <FormField
        label="Endereço"
        autoComplete="off"
        maxLength={STORE_ADDRESS_MAX_LENGTH}
        value={state.address}
        onChange={(event) => change({ address: event.target.value })}
        {...form.field("address")}
      />
      <TextareaField
        label="Trocas e devoluções"
        hint="Prazo, quem paga o envio e como pedir. Vira uma página da loja. Em compra pela internet, a lei dá 7 dias para desistir depois de receber."
        maxLength={STORE_RETURN_POLICY_MAX_LENGTH}
        value={state.returnPolicy}
        onChange={(event) => change({ returnPolicy: event.target.value })}
        {...form.field("returnPolicy")}
      />
    </FormSection>
  );
}
