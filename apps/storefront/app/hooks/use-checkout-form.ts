import { useSyncExternalStore } from "react";
import { type CheckoutForm, EMPTY_FORM } from "@/lib/checkout-form";

/**
 * Só na memória da aba, de propósito: são dados pessoais. Fora do componente
 * para a pessoa ir ao carrinho e voltar sem digitar tudo de novo.
 */
let form = EMPTY_FORM;
const listeners = new Set<() => void>();

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

/** No servidor, sempre vazio: a memória dele é de todo mundo. */
export function useCheckoutForm(): CheckoutForm {
  return useSyncExternalStore(
    subscribe,
    () => form,
    () => EMPTY_FORM,
  );
}

/**
 * Chamar só em evento ou efeito, que não rodam no servidor. Parte do que vale
 * agora: a busca do CEP responde fora de hora.
 */
export function updateCheckoutForm(
  change: (form: CheckoutForm) => CheckoutForm,
): CheckoutForm {
  form = change(form);
  for (const notify of listeners) notify();
  return form;
}
