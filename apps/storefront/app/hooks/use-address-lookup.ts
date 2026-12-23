import { isValidPostalCode, normalizePostalCode } from "@open-commerce/shared";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { updateCheckoutForm } from "@/hooks/use-checkout-form";
import { useDestination } from "@/hooks/use-destination";
import { askAddress } from "@/lib/checkout-client";
import {
  type CheckoutForm,
  changePostalCode,
  fillAddress,
  settleDestination,
  takeCartDestination,
} from "@/lib/checkout-form";
import { ShopperError } from "@/lib/shopper-error";

function failureText(failure: unknown): string {
  const { status, message } =
    failure instanceof ShopperError ? failure : new ShopperError(0);
  if (status === 404) {
    return "CEP não encontrado. Confira os números ou preencha a cidade e o estado.";
  }
  return status === 429
    ? message
    : "Não deu para buscar o CEP. Preencha a cidade e o estado.";
}

export interface AddressLookup {
  searching: boolean;
  /** A busca falhou; a pessoa preenche à mão. */
  notice: string | null;
  type: (postalCode: string) => void;
}

/** Busca o endereço assim que o CEP fica completo. */
export function useAddressLookup(form: CheckoutForm): AddressLookup {
  const saved = useDestination();
  const search = useRef<AbortController | null>(null);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  /** `quiet`: a pessoa não pediu nada, então a falha não vira aviso. */
  const lookUp = useCallback(async (postalCode: string, quiet: boolean) => {
    search.current?.abort();
    const controller = new AbortController();
    search.current = controller;
    setSearching(true);
    setNotice(null);
    try {
      const found = await askAddress(postalCode, controller.signal);
      if (controller.signal.aborted) return;
      updateCheckoutForm((now) => fillAddress(now, postalCode, found));
    } catch (failure) {
      if (controller.signal.aborted) return;
      // A cidade digitada enquanto a busca corria já serve.
      updateCheckoutForm(settleDestination);
      if (!quiet) setNotice(failureText(failure));
    }
    setSearching(false);
  }, []);

  // Só ao abrir: traz o CEP do carrinho e completa a rua, que ele não tem.
  const opening = useEffectEvent(() => {
    const { postalCode, street } = updateCheckoutForm((now) =>
      takeCartDestination(now, saved),
    );
    const digits = normalizePostalCode(postalCode);
    if (isValidPostalCode(digits) && street === "") void lookUp(digits, true);
  });
  useEffect(() => {
    opening();
    return () => search.current?.abort();
  }, []);

  function type(text: string): void {
    const digits = normalizePostalCode(text);
    const changed = digits !== normalizePostalCode(form.postalCode);
    updateCheckoutForm((now) => changePostalCode(now, text));
    if (!changed) return;
    search.current?.abort();
    setSearching(false);
    setNotice(null);
    if (isValidPostalCode(digits)) void lookUp(digits, false);
  }

  return { searching, notice, type };
}
