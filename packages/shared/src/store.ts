export const STORE_NAME_MAX_LENGTH = 60;
export const STORE_ADDRESS_MAX_LENGTH = 200;
export const STORE_EMAIL_MAX_LENGTH = 120;
export const STORE_RETURN_POLICY_MAX_LENGTH = 5000;
export const STORE_LEGAL_NAME_MAX_LENGTH = 120;
export const STORE_TAGLINE_MAX_LENGTH = 80;
export const STORE_INTRO_MAX_LENGTH = 240;
export const STORE_ABOUT_MAX_LENGTH = 3000;
export const STORE_PAYMENT_INFO_MAX_LENGTH = 160;
export const STORE_SHIPPING_INFO_MAX_LENGTH = 160;
export const STORE_PHOTO_ALT_MAX_LENGTH = 160;
/** Abaixo disso a foto fica borrada na abertura da loja. */
export const STORE_COVER_MIN_WIDTH = 1000;

/** Fotos da própria loja, fora dos produtos. */
export enum StoreImageSlot {
  LOGO = "logo",
  COVER = "cover",
  ABOUT = "about",
}

/** Só letras e números, em maiúsculas. */
export function normalizeDocument(text: string): string {
  return text.replace(/[^0-9a-z]/gi, "").toUpperCase();
}

function checkDigit(characters: string, weights: readonly number[]): number {
  // O CNPJ novo tem letras: cada caractere vale o código dele menos 48.
  const total = weights.reduce(
    (sum, weight, index) => sum + (characters.charCodeAt(index) - 48) * weight,
    0,
  );
  const rest = total % 11;
  return rest < 2 ? 0 : 11 - rest;
}

const CPF_WEIGHTS = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
const CNPJ_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function hasValidDigits(value: string, weights: readonly number[]): boolean {
  const base = value.slice(0, -2);
  const first = checkDigit(base, weights.slice(1));
  const second = checkDigit(`${base}${first}`, weights);
  return value === `${base}${first}${second}`;
}

/** CPF ou CNPJ já normalizado, com os dígitos verificadores certos. */
export function isValidDocument(value: string): boolean {
  if (/^(.)\1+$/.test(value)) return false;
  if (/^\d{11}$/.test(value)) return hasValidDigits(value, CPF_WEIGHTS);
  if (/^[0-9A-Z]{12}\d{2}$/.test(value)) {
    return hasValidDigits(value, CNPJ_WEIGHTS);
  }
  return false;
}

/** "CPF 000.000.000-00" ou "CNPJ 00.000.000/0000-00". */
export function formatDocument(value: string): string {
  return value.length === 11
    ? value.replace(/^(.{3})(.{3})(.{3})(.{2})$/, "CPF $1.$2.$3-$4")
    : value.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "CNPJ $1.$2.$3/$4-$5");
}

/** DDD e número, sem o 55 do Brasil. */
export function normalizePhone(text: string): string {
  const digits = text.replace(/\D/g, "");
  return digits.length > 11 && digits.startsWith("55")
    ? digits.slice(2)
    : digits;
}

export function isValidPhone(value: string): boolean {
  return /^[1-9]{2}(9\d{8}|[2-5]\d{7})$/.test(value);
}

export function formatPhone(value: string): string {
  return value.replace(/^(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
}

/**
 * Mais estrita que o padrão da internet: o e-mail vira link `mailto:` na loja,
 * então "?", "&", "%" e aspas ficam de fora.
 */
export function isValidEmail(value: string): boolean {
  return /^[a-z0-9_+-]+(\.[a-z0-9_+-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(
    value,
  );
}
