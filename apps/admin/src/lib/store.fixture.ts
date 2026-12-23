import { STORE_THEME_COLORS, StoreTheme } from "@open-commerce/shared";
import type { Store, StoreImage } from "@/lib/types";

/** Dados para os testes da loja. */
export function makePhoto(id: string): StoreImage {
  return {
    url: `/media/${id}.webp`,
    thumbUrl: `/media/${id}-sm.webp`,
    width: 1600,
    height: 900,
  };
}

export function makeStore(changes: Partial<Store> = {}): Store {
  const theme = StoreTheme.ESSENTIAL;
  return {
    name: "Oficina da Lia",
    theme,
    colors: { ...STORE_THEME_COLORS[theme] },
    document: "11222333000181",
    address: "Rua das Flores, 10",
    email: "oi@loja.com.br",
    whatsapp: "41987654321",
    returnPolicy: "Até 7 dias.",
    legalName: "Lia Prado Bolsas ME",
    tagline: "Bolsas para usar todo dia",
    intro: "Costuradas em Curitiba.",
    about: "Começamos em 2016.\n\nHoje somos três.",
    coverAlt: "Bolsa no ombro",
    aboutPhotoAlt: "Lia na oficina",
    paymentInfo: "Pix ou cartão",
    shippingInfo: "Correios",
    logo: null,
    cover: null,
    aboutPhoto: null,
    revision: 4,
    ...changes,
  };
}
