import { useEffect, useRef } from "react";
import { useSessionExpired } from "@/hooks/use-session-expired";

/**
 * Os campos travam enquanto salva, e um campo travado perde o foco. Devolve o
 * foco a quem estava com ele quando o salvamento terminar.
 */
export function useSaveFocus(isPending: boolean) {
  const sessionExpired = useSessionExpired();
  const lastFocus = useRef<Element | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isPending || sessionExpired || !lastFocus.current) return;
    const previous = lastFocus.current;
    lastFocus.current = null;
    if (document.activeElement !== document.body) return;
    if (previous instanceof HTMLElement && previous.isConnected) {
      previous.focus({ preventScroll: true });
      // Só rola se a barra, que cresce com o erro, tiver coberto o campo.
      previous.scrollIntoView({ block: "nearest" });
    } else saveButton.current?.focus({ preventScroll: true });
  }, [isPending, sessionExpired]);

  return {
    saveButton,
    rememberFocus: () => {
      lastFocus.current = document.activeElement;
    },
  };
}
