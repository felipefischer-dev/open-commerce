import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import type { Confirmation } from "@/components/confirm-dialog";

/** Pergunta antes de sair com alterações: links, voltar e fechar a aba. */
export function useLeaveGuard(dirty: boolean) {
  const leaving = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !leaving.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!dirty) return;
    function warn(event: BeforeUnloadEvent): void {
      if (!leaving.current) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const confirmation: Confirmation | null =
    blocker.state === "blocked"
      ? {
          title: "Sair sem salvar?",
          description: "As alterações deste produto ainda não foram salvas.",
          confirmLabel: "Sair sem salvar",
          cancelLabel: "Continuar editando",
          destructive: true,
          onConfirm: () => blocker.proceed(),
        }
      : null;

  return {
    confirmation,
    stay: () => {
      if (blocker.state === "blocked") blocker.reset();
    },
    /** Libera a próxima navegação, depois de criar ou excluir. */
    allowLeaving: () => {
      leaving.current = true;
    },
  };
}
