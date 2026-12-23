import {
  STORE_PAYMENT_INFO_MAX_LENGTH,
  STORE_SHIPPING_INFO_MAX_LENGTH,
} from "@open-commerce/shared";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { StoreFormApi } from "@/hooks/use-store-form";

export function PurchaseSection({ form }: { form: StoreFormApi }) {
  const { state, change } = form;

  return (
    <FormSection
      title="Como comprar"
      description="Aparece perto do botão de pedir."
    >
      <FormField
        label="Pagamento"
        hint="Exemplo: Pix ou cartão, combinado pelo WhatsApp antes do envio."
        autoComplete="off"
        maxLength={STORE_PAYMENT_INFO_MAX_LENGTH}
        value={state.paymentInfo}
        onChange={(event) => change({ paymentInfo: event.target.value })}
        {...form.field("paymentInfo")}
      />
      <FormField
        label="Frete"
        hint="Exemplo: Correios, com o valor informado pelo seu CEP."
        autoComplete="off"
        maxLength={STORE_SHIPPING_INFO_MAX_LENGTH}
        value={state.shippingInfo}
        onChange={(event) => change({ shippingInfo: event.target.value })}
        {...form.field("shippingInfo")}
      />
    </FormSection>
  );
}
