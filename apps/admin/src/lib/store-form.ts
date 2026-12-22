import {
  formatDocument,
  formatPhone,
  isHexColor,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  normalizeDocument,
  normalizePhone,
  STORE_THEME_COLORS,
  type StoreColors,
  type StoreTheme,
} from "@open-commerce/shared";
import type { Store } from "@/lib/types";

/** O que está digitado, ainda sem conferir. */
export type StoreFormState = Omit<Store, "revision">;

export type StoreField =
  | "name"
  | "primary"
  | "background"
  | "document"
  | "address"
  | "email"
  | "whatsapp"
  | "returnPolicy";

export function fromStore({ revision: _, ...store }: Store): StoreFormState {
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
    state.document.trim() === "" && "CPF ou CNPJ",
    state.address.trim() === "" && "endereço",
    state.whatsapp.trim() === "" && state.email.trim() === "" && "contato",
    state.returnPolicy.trim() === "" && "trocas e devoluções",
  ].filter((item) => item !== false);
}

export function toPayload(state: StoreFormState, revision: number): Store {
  return {
    name: state.name.trim(),
    theme: state.theme,
    colors: previewColors(state),
    document: normalizeDocument(state.document),
    address: state.address.trim(),
    email: state.email.trim(),
    whatsapp: normalizePhone(state.whatsapp),
    returnPolicy: state.returnPolicy.trim(),
    revision,
  };
}
