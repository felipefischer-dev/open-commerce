import { useEffect, useState } from "react";
import {
  type DeliveryFormState,
  fromSettings,
  isDirty,
  type SavedDelivery,
  shouldReplaceForm,
  validateDelivery,
} from "@/lib/delivery-form";
import type { DeliverySettings } from "@/lib/types";

export function useDeliveryForm(settings: DeliverySettings) {
  const [saved, setSaved] = useState<SavedDelivery>(() => ({
    state: fromSettings(settings),
    revision: settings.revision,
  }));
  const [state, setState] = useState(saved.state);
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ field: string } | null>(
    null,
  );

  const errors = validateDelivery(state);
  const dirty = isDirty(saved, state);

  function reset(next: DeliverySettings): void {
    const fresh = fromSettings(next);
    setSaved({ state: fresh, revision: next.revision });
    setState(fresh);
    setTouched(new Set());
    setSubmitted(false);
  }

  if (shouldReplaceForm(saved, state, settings.revision)) reset(settings);

  useEffect(() => {
    if (!focusTarget) return;
    const name = CSS.escape(focusTarget.field);
    document.querySelector<HTMLElement>(`[data-field="${name}"]`)?.focus();
  }, [focusTarget]);

  function errorFor(name: string): string | undefined {
    return submitted || touched.has(name) ? errors.get(name) : undefined;
  }

  /** O que cada campo recebe. `tidy` arruma o texto ao sair dele. */
  function field(name: string, tidy?: () => void) {
    return {
      "data-field": name,
      error: errorFor(name),
      onBlur: () => {
        setTouched((current) => new Set(current).add(name));
        tidy?.();
      },
    };
  }

  /** Mostra todos os erros e leva ao primeiro. Devolve se pode salvar. */
  function submit(): boolean {
    const [first] = errors.keys();
    if (first === undefined) return true;
    setSubmitted(true);
    setFocusTarget({ field: first });
    return false;
  }

  return {
    state,
    /** Recebe a mudança, para duas seguidas não se perderem. */
    update: (change: (state: DeliveryFormState) => DeliveryFormState) =>
      setState(change),
    field,
    errorFor,
    /** Leva o foco ao elemento com esse `data-field`, depois da renderização. */
    focusField: (name: string) => setFocusTarget({ field: name }),
    dirty,
    revision: saved.revision,
    reset,
    submit,
  };
}

export type DeliveryFormApi = ReturnType<typeof useDeliveryForm>;
