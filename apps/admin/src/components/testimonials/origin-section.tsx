import {
  TESTIMONIAL_SOURCE_LABELS,
  TestimonialSource,
} from "@open-commerce/shared";
import { FormSection } from "@/components/form-section";
import { RadioField } from "@/components/radio-field";
import type { TestimonialFormApi } from "@/hooks/use-testimonial-form";
import { RATINGS } from "@/lib/testimonial-form";
import { ratingLabel } from "@/lib/testimonials";

const SOURCES = Object.values(TestimonialSource).map((value) => ({
  value,
  label: TESTIMONIAL_SOURCE_LABELS[value],
}));

const RATING_CHOICES: { value: number | null; label: string }[] = [
  { value: null, label: "O cliente não deu nota" },
  ...RATINGS.map((value) => ({ value, label: ratingLabel(value) })),
];

export function OriginSection({ form }: { form: TestimonialFormApi }) {
  const { state, change } = form;
  return (
    <FormSection title="Origem e nota">
      <RadioField
        legend="Por onde chegou"
        choices={SOURCES}
        value={state.source ?? undefined}
        onChange={(source) => change({ source })}
        {...form.field("source")}
      />
      <RadioField
        legend="Nota"
        hint="Use a nota que o cliente deu."
        choices={RATING_CHOICES}
        value={state.rating}
        onChange={(rating) => change({ rating })}
        {...form.field("rating")}
      />
    </FormSection>
  );
}
