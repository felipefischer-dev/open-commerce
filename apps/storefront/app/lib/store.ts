import { STORE_THEME_COLORS, StoreTheme } from "@open-commerce/shared";
import { useRouteLoaderData } from "react-router";
import type { loader } from "@/root";
import type { Store } from "./types";

/** Vale quando a API não responde: a página de erro ainda precisa de cores. */
const FALLBACK: Store = {
  name: "",
  theme: StoreTheme.ESSENTIAL,
  colors: STORE_THEME_COLORS[StoreTheme.ESSENTIAL],
  document: "",
  address: "",
  email: "",
  whatsapp: "",
  returnPolicy: "",
};

export function useStore(): Store {
  return useRouteLoaderData<typeof loader>("root") ?? FALLBACK;
}

export function storeName(store: Store): string {
  return store.name || "Loja";
}
