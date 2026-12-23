import { useId } from "react";
import { FieldError } from "@/components/field-error";
import { FormSection } from "@/components/form-section";
import type { TestimonialFormApi } from "@/hooks/use-testimonial-form";
import { afterPointer } from "@/lib/pointer-gate";

const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" });

export function ConsentSection({
  form,
  consentedAt,
}: {
  form: TestimonialFormApi;
  /** Última confirmação; null no cadastro. */
  consentedAt: string | null;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const { error, onBlur, ...field } = form.field("consent");
  const describedBy = [consentedAt && hintId, error && errorId].filter(Boolean);

  return (
    <FormSection title="Autorização">
      <div className="space-y-2">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2.5 has-disabled:opacity-50">
          <input
            type="checkbox"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy.join(" ") || undefined}
            checked={form.consent}
            onChange={(event) => form.setConsent(event.target.checked)}
            onBlur={() => afterPointer(onBlur)}
            className="mt-0.5 size-5 shrink-0 rounded-sm accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            {...field}
          />
          O cliente autorizou mostrar na loja o nome, o texto e a foto, se
          houver.
        </label>
        <FieldError id={errorId} message={error} />
        {consentedAt ? (
          <p id={hintId} className="text-sm text-muted-foreground">
            Última confirmação em {dateFormat.format(new Date(consentedAt))}.
            Confirme de novo para salvar.
          </p>
        ) : null}
      </div>
    </FormSection>
  );
}
