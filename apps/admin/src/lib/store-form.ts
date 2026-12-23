import {
  formatDocument,
  formatPhone,
  isHexColor,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  normalizeDocument,
  normalizePhone,
  STORE_ABOUT_MAX_LENGTH,
  STORE_INTRO_MAX_LENGTH,
  STORE_LEGAL_NAME_MAX_LENGTH,
  STORE_PAYMENT_INFO_MAX_LENGTH,
  STORE_SHIPPING_INFO_MAX_LENGTH,
  STORE_TAGLINE_MAX_LENGTH,
  STORE_THEME_COLORS,
  type StoreColors,
  type StoreTheme,
} from "@open-commerce/shared";
import type { Store } from "@/lib/types";
import type { SaveStorePayload } from "@/requests/store.requests";

const count = new Intl.NumberFormat("pt-BR");

/** O que está digitado, ainda sem conferir. As fotos são salvas à parte. */
export type StoreFormState = Omit<
  Store,
  "revision" | "logo" | "cover" | "aboutPhoto"
>;

export type StoreField =
  | "name"
  | "primary"
  | "background"
  | "tagline"
  | "intro"
  | "coverAlt"
  | "about"
  | "aboutPhotoAlt"
  | "paymentInfo"
  | "shippingInfo"
  | "legalName"
  | "document"
  | "address"
  | "email"
  | "whatsapp"
  | "returnPolicy";

export function fromStore({
  revision: _revision,
  logo: _logo,
  cover: _cover,
  aboutPhoto: _aboutPhoto,
  ...store
}: Store): StoreFormState {
  return {
    ...store,
    document: tidyDocument(store.document),
    whatsapp: tidyPhone(store.whatsapp),
  };
}

/** A última versão da loja que a tela recebeu. */
export interface SavedStore {
  state: StoreFormState;
  revision: number;
}

export function isDirty(saved: SavedStore, state: StoreFormState): boolean {
  return JSON.stringify(state) !== JSON.stringify(saved.state);
}

/**
 * Uma leitura mais nova só entra se não houver nada digitado para perder.
 * Com alterações na tela, a revisão antiga fica e o salvamento avisa (409).
 */
export function shouldReplaceForm(
  saved: SavedStore,
  state: StoreFormState,
  revision: number,
): boolean {
  return revision > saved.revision && !isDirty(saved, state);
}

/** Cor digitada, com ou sem "#". O que não é cor fica como está. */
export function tidyColor(text: string): string {
  const color = `#${text.trim().replace(/^#/, "").toLowerCase()}`;
  return isHexColor(color) ? color : text;
}

export function tidyDocument(text: string): string {
  const value = normalizeDocument(text);
  // O rótulo "CPF" ou "CNPJ" já está no campo.
  return isValidDocument(value)
    ? formatDocument(value).replace(/^\S+ /, "")
    : text;
}

export function tidyPhone(text: string): string {
  const value = normalizePhone(text);
  return isValidPhone(value) ? formatPhone(value) : text;
}

function isThemeDefault(theme: StoreTheme, colors: StoreColors): boolean {
  const standard = STORE_THEME_COLORS[theme];
  return (
    tidyColor(colors.primary) === standard.primary &&
    tidyColor(colors.background) === standard.background
  );
}

export function hasCustomColors(state: StoreFormState): boolean {
  return !isThemeDefault(state.theme, state.colors);
}

/** As cores acompanham o tema só enquanto ninguém mexeu nelas. */
export function changeTheme(
  state: StoreFormState,
  theme: StoreTheme,
): StoreFormState {
  return hasCustomColors(state)
    ? { ...state, theme }
    : { ...state, theme, colors: { ...STORE_THEME_COLORS[theme] } };
}

/** Cores para a prévia: um código pela metade usa a cor do tema. */
export function previewColors({ theme, colors }: StoreFormState): StoreColors {
  const standard = STORE_THEME_COLORS[theme];
  const pick = (text: string, fallback: string) => {
    const color = tidyColor(text);
    return isHexColor(color) ? color : fallback;
  };
  return {
    primary: pick(colors.primary, standard.primary),
    background: pick(colors.background, standard.background),
  };
}

/** Na ordem da tela. */
const TEXT_LIMITS = [
  ["tagline", STORE_TAGLINE_MAX_LENGTH],
  ["intro", STORE_INTRO_MAX_LENGTH],
  ["about", STORE_ABOUT_MAX_LENGTH],
  ["paymentInfo", STORE_PAYMENT_INFO_MAX_LENGTH],
  ["shippingInfo", STORE_SHIPPING_INFO_MAX_LENGTH],
  ["legalName", STORE_LEGAL_NAME_MAX_LENGTH],
] as const;

/** Na ordem da tela, para o foco ir ao primeiro erro. */
export function validateStore(
  state: StoreFormState,
): ReadonlyMap<StoreField, string> {
  const errors = new Map<StoreField, string>();
  const colorMessage = "Use um código de cor, como #1e3a5f";
  if (state.name.trim() === "") errors.set("name", "Informe o nome da loja");
  if (!isHexColor(tidyColor(state.colors.primary))) {
    errors.set("primary", colorMessage);
  }
  if (!isHexColor(tidyColor(state.colors.background))) {
    errors.set("background", colorMessage);
  }
  for (const [field, max] of TEXT_LIMITS) {
    if (state[field].trim().length > max) {
      errors.set(field, `Use até ${count.format(max)} caracteres`);
    }
  }
  const document = normalizeDocument(state.document);
  if (state.document.trim() !== "" && !isValidDocument(document)) {
    errors.set("document", "Confira o CPF ou CNPJ: os números não batem");
  }
  const whatsapp = normalizePhone(state.whatsapp);
  if (state.whatsapp.trim() !== "" && !isValidPhone(whatsapp)) {
    errors.set("whatsapp", "Informe com DDD, como (11) 98765-4321");
  }
  const email = state.email.trim();
  if (email !== "" && !isValidEmail(email)) {
    errors.set("email", "Confira o e-mail, como contato@minhaloja.com.br");
  }
  return errors;
}

/** O que quem compra procura e a loja ainda não mostra. */
export function missingInfo(state: StoreFormState): string[] {
  return [
    state.paymentInfo.trim() === "" && "pagamento",
    state.shippingInfo.trim() === "" && "frete",
    state.legalName.trim() === "" && "razão social ou nome completo",
    state.document.trim() === "" && "CPF ou CNPJ",
    state.address.trim() === "" && "endereço",
    state.whatsapp.trim() === "" && state.email.trim() === "" && "contato",
    state.returnPolicy.trim() === "" && "trocas e devoluções",
  ].filter((item) => item !== false);
}

/** Âncoras das seções da tela. */
export const STORE_SECTION = {
  opening: "abertura",
  story: "historia",
} as const;

export interface MissingHomeItem {
  label: string;
  section: (typeof STORE_SECTION)[keyof typeof STORE_SECTION];
}

/** O que deixa a página inicial com cara de loja de verdade e ainda falta. */
export function missingHome(
  state: StoreFormState,
  photos: Pick<Store, "cover">,
): MissingHomeItem[] {
  const { opening, story } = STORE_SECTION;
  return [
    photos.cover === null && { label: "foto de capa", section: opening },
    state.tagline.trim() === "" && {
      label: "frase de abertura",
      section: opening,
    },
    state.about.trim() === "" && { label: "história", section: story },
  ].filter((item) => item !== false);
}

export function toPayload(
  state: StoreFormState,
  revision: number,
): SaveStorePayload {
  return {
    name: state.name.trim(),
    theme: state.theme,
    colors: previewColors(state),
    document: normalizeDocument(state.document),
    address: state.address.trim(),
    email: state.email.trim(),
    whatsapp: normalizePhone(state.whatsapp),
    returnPolicy: state.returnPolicy.trim(),
    legalName: state.legalName.trim(),
    tagline: state.tagline.trim(),
    intro: state.intro.trim(),
    about: state.about.trim(),
    coverAlt: state.coverAlt.trim(),
    aboutPhotoAlt: state.aboutPhotoAlt.trim(),
    paymentInfo: state.paymentInfo.trim(),
    shippingInfo: state.shippingInfo.trim(),
    revision,
  };
}
