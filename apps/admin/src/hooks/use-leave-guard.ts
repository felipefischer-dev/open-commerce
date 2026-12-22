import { useEffect, useRef } from "react";
import { useBlocker } from "react-router";
import type { Confirmation } from "@/components/confirm-dialog";
import { hasPendingWork, leaveQuestion, type PendingWork } from "@/lib/leave";

/** Pergunta antes de sair com algo pendente: links, voltar e fechar a aba. */
export function useLeaveGuard(work: PendingWork) {
  const pending = hasPendingWork(work);
  const leaving = useRef(false);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      pending &&
      !leaving.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  useEffect(() => {
    if (!pending) return;
    function warn(event: BeforeUnloadEvent): void {
      if (!leaving.current) event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  const confirmation: Confirmation | null =
    blocker.state === "blocked"
      ? {
          ...leaveQuestion(work),
          cancelLabel: "Continuar editando",
          destructive: true,
          onConfirm: () => blocker.proceed(),
        }
      : null;

  return {
    confirmation,
    /** Só no cancelamento: depois de confirmar, desfaria a saída. */
    stay: () => {
      if (blocker.state === "blocked") blocker.reset();
    },
    /** Libera a próxima navegação, depois de criar ou excluir. */
    allowLeaving: () => {
      leaving.current = true;
    },
  };
}
