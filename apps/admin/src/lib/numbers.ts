import { formatCents } from "@open-commerce/shared";

const BRAZILIAN_PRICE = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{0,2}))?$/;
const DOT_PRICE = /^(\d+)\.(\d{1,2})$/;

/**
 * Preço digitado em centavos, ou null se não der para entender.
 * Junta os dígitos como texto: `59.9 * 100` em ponto flutuante erra centavos.
 */
export function parsePrice(text: string): number | null {
  const amount = text.trim().replace(/^R\$\s*/i, "");
  const match = BRAZILIAN_PRICE.exec(amount) ?? DOT_PRICE.exec(amount);
  if (!match) return null;
  const [, reais = "", cents = ""] = match;
  return Number(reais.replaceAll(".", "") + cents.padEnd(2, "0"));
}

/** Texto do campo depois de sair dele. O que não é preço fica como foi digitado. */
export function tidyPrice(text: string): string {
  const cents = parsePrice(text);
  return cents === null ? text : formatCents(cents);
}

/** Inteiro sem sinal, com ou sem ponto de milhar. */
export function parseInteger(text: string): number | null {
  const digits = text.trim();
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(digits)) return null;
  return Number(digits.replaceAll(".", ""));
}

/** Medida com vírgula ou ponto decimal. */
export function parseMeasure(text: string): number | null {
  const amount = text.trim().replace(",", ".");
  return /^\d+(\.\d+)?$/.test(amount) ? Number(amount) : null;
}
