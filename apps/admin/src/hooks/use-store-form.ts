import { useEffect, useState } from "react";
import {
  fromStore,
  type StoreField,
  type StoreFormState,
  validateStore,
} from "@/lib/store-form";
import type { Store } from "@/lib/types";

export function useStoreForm(store: Store) {
  const [saved, setSaved] = useState(() => ({
    state: fromStore(store),
    revision: store.revision,
  }));
  const [state, setState] = useState(saved.state);
  const [touched, setTouched] = useState<ReadonlySet<StoreField>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ field: StoreField } | null>(
    null,
  );

  const errors = validateStore(state);
  const dirty = JSON.stringify(state) !== JSON.stringify(saved.state);

  function reset(next: Store): void {
    const fresh = fromStore(next);
    setSaved({ state: fresh, revision: next.revision });
    setState(fresh);
    setTouched(new Set());
    setSubmitted(false);
  }

  // Uma leitura mais nova só entra se não houver nada digitado para perder.
  // Com alterações na tela, a revisão antiga fica e o salvamento avisa (409).
  if (store.revision > saved.revision && !dirty) reset(store);

  useEffect(() => {
    if (!focusTarget) return;
    document
      .querySelector<HTMLElement>(`[data-field="${focusTarget.field}"]`)
      ?.focus();
  }, [focusTarget]);

  function change(changes: Partial<StoreFormState>): void {
    setState((current) => ({ ...current, ...changes }));
  }

  /** O que cada campo recebe. `tidy` arruma o texto ao sair dele. */
  function field(name: StoreField, tidy?: () => void) {
    return {
      "data-field": name,
      error: submitted || touched.has(name) ? errors.get(name) : undefined,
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
    update: setState,
    change,
    field,
    dirty,
    revision: saved.revision,
    reset,
    submit,
  };
}

export type StoreFormApi = ReturnType<typeof useStoreForm>;
