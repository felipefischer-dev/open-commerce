import { normalizePostalCode } from "@open-commerce/shared";
import { useSyncExternalStore } from "react";
import { createBrowserStore } from "@/lib/browser-store";
import { parseDestination } from "@/lib/quote-input";
import type { Destination } from "@/lib/types";

function parse(text: string): Destination | null {
  try {
    return parseDestination(JSON.parse(text));
  } catch {
    return null;
  }
}

/** Só nesta aba: o CEP some quando ela fecha. */
const store = createBrowserStore<Destination | null>({
  storage: () => window.sessionStorage,
  key: "entrega:v1",
  parse,
  empty: null,
});

export function useDestination(): Destination | null {
  return useSyncExternalStore(store.subscribe, store.read, () => null);
}

export const setDestination = store.write;

/**
 * O CEP cuja cidade a pessoa digitou, ou vazio. Pode ter erro de digitação:
 * pedir o mesmo CEP de novo busca outra vez.
 */
export const typedCityCode = createBrowserStore<string>({
  storage: () => window.sessionStorage,
  key: "cidade-digitada:v1",
  parse: normalizePostalCode,
  empty: "",
});
