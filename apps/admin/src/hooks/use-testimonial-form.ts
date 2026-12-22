import { useEffect, useState } from "react";
import {
  emptyTestimonial,
  fromTestimonial,
  isDirty,
  onNewerReading,
  type TestimonialField,
  type TestimonialFormState,
  toPayload,
  validateTestimonial,
} from "@/lib/testimonial-form";
import type { Testimonial } from "@/lib/types";
import type { SaveTestimonialPayload } from "@/requests/testimonials.requests";

export function useTestimonialForm(testimonial: Testimonial | null) {
  const [saved, setSaved] = useState(() =>
    testimonial ? fromTestimonial(testimonial) : emptyTestimonial(),
  );
  const [state, setState] = useState(saved);
  /** Começa desmarcada também na edição: cada salvamento confirma de novo. */
  const [consent, setConsent] = useState(false);
  const [latest, setLatest] = useState(testimonial);
  const [touched, setTouched] = useState<ReadonlySet<TestimonialField>>(
    new Set(),
  );
  const [submitted, setSubmitted] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ field: string } | null>(
    null,
  );

  const errors = validateTestimonial(state, consent);
  const dirty = isDirty(state, saved);

  function reset(next: Testimonial): void {
    const fresh = fromTestimonial(next);
    setSaved(fresh);
    setState(fresh);
    setConsent(false);
    setTouched(new Set());
    setSubmitted(false);
  }

  if (testimonial && testimonial !== latest) {
    setLatest(testimonial);
    const fresh = fromTestimonial(testimonial);
    const action = onNewerReading(state, saved, fresh);
    if (action === "reset") reset(testimonial);
    // Sem isto, voltar ao texto antigo pareceria não ter nada para salvar.
    if (action === "rebase") setSaved(fresh);
  }

  useEffect(() => {
    if (!focusTarget) return;
    document
      .querySelector<HTMLElement>(`[data-field="${focusTarget.field}"]`)
      ?.focus();
  }, [focusTarget]);

  function change(changes: Partial<TestimonialFormState>): void {
    setState((current) => ({ ...current, ...changes }));
  }

  function field(name: TestimonialField) {
    return {
      "data-field": name,
      error: submitted || touched.has(name) ? errors.get(name) : undefined,
      onBlur: () => setTouched((current) => new Set(current).add(name)),
    };
  }

  /** O que enviar. Se falta algo, mostra os erros, leva ao primeiro e dá null. */
  function submit(): SaveTestimonialPayload | null {
    const [first] = errors.keys();
    if (first === undefined) return toPayload(state, consent);
    setSubmitted(true);
    setFocusTarget({ field: first });
    return null;
  }

  return {
    state,
    change,
    consent,
    setConsent,
    field,
    /** Leva o foco ao elemento com esse `data-field`, depois da renderização. */
    focusField: (name: string) => setFocusTarget({ field: name }),
    dirty,
    reset,
    submit,
  };
}

export type TestimonialFormApi = ReturnType<typeof useTestimonialForm>;
