import { useEffect, useState } from "react";
import { askOrder } from "@/lib/checkout-client";
import { createOrderWatcher, type KnownOrder } from "@/lib/order-watcher";

/** O pedido da tela, que se atualiza enquanto espera o pagamento. */
export function useOrder(
  token: string,
  initial: KnownOrder,
): KnownOrder & { refresh: () => void } {
  const [known, setKnown] = useState(initial);
  const [watcher] = useState(() =>
    createOrderWatcher({
      initial,
      ask: (signal) => askOrder(token, signal),
      show: setKnown,
      isVisible: () => document.visibilityState === "visible",
    }),
  );

  useEffect(() => {
    // Voltar do Mercado Pago pode trazer a página guardada, com dados antigos.
    const back = (event: PageTransitionEvent) => {
      if (event.persisted) watcher.refresh();
    };
    watcher.wake();
    document.addEventListener("visibilitychange", watcher.comeBack);
    window.addEventListener("pageshow", back);
    return () => {
      watcher.stop();
      document.removeEventListener("visibilitychange", watcher.comeBack);
      window.removeEventListener("pageshow", back);
    };
  }, [watcher]);

  return { ...known, refresh: watcher.refresh };
}
