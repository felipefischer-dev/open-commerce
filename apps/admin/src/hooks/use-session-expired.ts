import { useSyncExternalStore } from "react";
import { isSessionExpired, subscribeSession } from "@/lib/session";

/** A API recusou a sessão com o painel aberto. */
export function useSessionExpired(): boolean {
  return useSyncExternalStore(subscribeSession, isSessionExpired);
}
