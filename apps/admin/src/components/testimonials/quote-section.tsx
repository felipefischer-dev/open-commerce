import { TESTIMONIAL_NAME_MAX_LENGTH } from "@open-commerce/shared";
import { FormField, TextareaField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import type { TestimonialFormApi } from "@/hooks/use-testimonial-form";
import { remainingText } from "@/lib/testimonial-form";

export function QuoteSection({ form }: { form: TestimonialFormApi }) {
  const { state, change } = form;
  return (
    <FormSection title="Mensagem">
      <FormField
        label="Nome do cliente"
        hint="Como ele autorizou aparecer. Pode ser só o primeiro nome."
        autoComplete="off"
        required
        maxLength={TESTIMONIAL_NAME_MAX_LENGTH}
        value={state.name}
        onChange={(event) => change({ name: event.target.value })}
        {...form.field("name")}
      />
      {/* Sem maxLength: colar um texto longo cortaria a fala do cliente. */}
      <TextareaField
        label="Depoimento"
        hint={`Copie como o cliente escreveu. ${remainingText(state.text)}`}
        required
        value={state.text}
        onChange={(event) => change({ text: event.target.value })}
        {...form.field("text")}
      />
    </FormSection>
  );
}
