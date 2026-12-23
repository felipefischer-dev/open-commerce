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
