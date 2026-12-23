import { STORE_THEME_COLORS, StoreTheme } from "@open-commerce/shared";
import { useRouteLoaderData } from "react-router";
import type { loader } from "@/root";
import type { Store } from "./types";

/** Vale quando a API não responde: a página de erro ainda precisa de cores. */
const FALLBACK: Store = {
  name: "",
  theme: StoreTheme.SHOWCASE,
  colors: STORE_THEME_COLORS[StoreTheme.SHOWCASE],
  document: "",
  address: "",
  email: "",
  whatsapp: "",
  returnPolicy: "",
  legalName: "",
  tagline: "",
  intro: "",
  about: "",
  coverAlt: "",
  aboutPhotoAlt: "",
  paymentInfo: "",
  shippingInfo: "",
  logo: null,
  cover: null,
  aboutPhoto: null,
};

export function useStore(): Store {
  return useRouteLoaderData<typeof loader>("root")?.store ?? FALLBACK;
}

/** Falso também quando não deu para saber: a venda segue pelo contato. */
export function useCheckoutEnabled(): boolean {
  return useRouteLoaderData<typeof loader>("root")?.checkoutEnabled ?? false;
}

export function storeName(store: Store): string {
  return store.name || "Loja";
}
