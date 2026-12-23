import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { changeCart } from "@/hooks/use-cart";
import { updateCheckoutForm } from "@/hooks/use-checkout-form";
import { attemptStore } from "@/lib/attempt-store";
import { askOrder, sendOrder } from "@/lib/checkout-client";
import { EMPTY_FORM } from "@/lib/checkout-form";
import { createOrderSubmitter, type OrderSubmitter } from "@/lib/submit-order";

/** Liga o envio do pedido ao navegador. */
export function useSubmitOrder(): OrderSubmitter {
  const navigate = useNavigate();
  const go = useRef(navigate);
  useEffect(() => {
    go.current = navigate;
  }, [navigate]);
  const [submitter] = useState(() =>
    createOrderSubmitter({
      send: sendOrder,
      readOrder: askOrder,
      attempts: attemptStore,
      changeCart,
      clearForm: () => {
        updateCheckoutForm(() => EMPTY_FORM);
      },
      now: Date.now,
      replaceUrl: (path) => {
        // O estado é do roteador, que conta as páginas por ele.
        window.history.replaceState(window.history.state, "", path);
      },
      isAt: (path) => window.location.pathname === path,
      showOrder: async (path) => {
        await go.current(path, { replace: true });
      },
      open: (url) => window.location.assign(url),
      focusPage: () => document.getElementById("conteudo")?.focus(),
    }),
  );
  useEffect(() => submitter.stop, [submitter]);
  return submitter;
}
