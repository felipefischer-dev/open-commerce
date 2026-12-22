import { useCallback, useEffect, useState } from "react";
import {
  emptyForm,
  fromProduct,
  type ProductFormState,
} from "@/lib/product-form";
import { validateProduct } from "@/lib/product-validation";
import type { Product } from "@/lib/types";

interface Snapshot {
  state: ProductFormState;
  revision: number;
}

function snapshot(product: Product | null): Snapshot {
  return product
    ? { state: fromProduct(product), revision: product.revision }
    : { state: emptyForm(), revision: 0 };
}

/** O que cada campo recebe: `<FormField {...form.field(FIELD.name)} />`. */
export interface FieldProps {
  "data-field": string;
  error: string | undefined;
  onBlur: () => void;
}

export interface ProductFormApi {
  state: ProductFormState;
  /** `update` e `touch` não mudam entre renderizações. */
  update: (change: (state: ProductFormState) => ProductFormState) => void;
  errorFor: (field: string) => string | undefined;
  touch: (field: string) => void;
  field: (field: string) => FieldProps;
  /** Leva o foco ao elemento com esse `data-field`, depois da renderização. */
  focusField: (field: string) => void;
}

export function useProductForm(product: Product | null) {
  const [saved, setSaved] = useState(() => snapshot(product));
  const [state, setState] = useState(saved.state);
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ field: string } | null>(
    null,
  );

  const errors = validateProduct(state);
  const dirty =
    state !== saved.state &&
    JSON.stringify(state) !== JSON.stringify(saved.state);

  function reset(next: Product): void {
    const fresh = snapshot(next);
    setSaved(fresh);
    setState(fresh.state);
    setTouched(new Set());
    setSubmitted(false);
  }

  // Uma leitura mais nova só entra se não houver nada digitado para perder.
  // Com alterações na tela, a revisão antiga fica e o salvamento avisa (409).
  const newer = product && product.revision > saved.revision ? product : null;
  if (newer && !dirty) reset(newer);

  useEffect(() => {
    if (!focusTarget) return;
    const name = CSS.escape(focusTarget.field);
    document.querySelector<HTMLElement>(`[data-field="${name}"]`)?.focus();
  }, [focusTarget]);

  function errorFor(field: string): string | undefined {
    return submitted || touched.has(field) ? errors.get(field) : undefined;
  }

  const touch = useCallback((field: string): void => {
    setTouched((current) =>
      current.has(field) ? current : new Set(current).add(field),
    );
  }, []);

  const form: ProductFormApi = {
    state,
    update: setState,
    errorFor,
    touch,
    field: (field) => ({
      "data-field": field,
      error: errorFor(field),
      onBlur: () => touch(field),
    }),
    focusField: (field) => setFocusTarget({ field }),
  };

  /** Mostra todos os erros e leva ao primeiro. Devolve se pode salvar. */
  function submit(ready: ProductFormState): boolean {
    setState(ready);
    const [first] = validateProduct(ready).keys();
    if (first === undefined) return true;
    setSubmitted(true);
    setFocusTarget({ field: first });
    return false;
  }

  return { form, dirty, revision: saved.revision, reset, submit };
}
