import { useCallback, useEffect, useRef, useState } from "react";
import { type BlockerFunction, useBlocker, useNavigate } from "react-router";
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
        // Depois de um Voltar, o endereço já é o da outra página.
        if (window.location.pathname !== "/finalizar") return;
        // O estado é do roteador, que conta as páginas por ele.
        window.history.replaceState(window.history.state, "", path);
      },
      showOrder: async (path) => {
        await go.current(path, { replace: true });
      },
      open: (url) => {
        // O Voltar abre o pedido na altura em que a pessoa saiu daqui.
        window.scrollTo(0, 0);
        window.location.assign(url);
      },
      focusPage: () => document.getElementById("conteudo")?.focus(),
    }),
  );
  // Não segura ninguém: é como o roteador conta, na hora do clique, aonde vai.
  useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) => {
        const { pathname } = nextLocation;
        submitter.goingTo(
          pathname === currentLocation.pathname ? null : pathname,
        );
        return false;
      },
      [submitter],
    ),
  );
  useEffect(() => submitter.stop, [submitter]);
  return submitter;
}
