import { isValidPostalCode, isValidState } from "@open-commerce/shared";
import { parseItems } from "./cart";
import type { Destination, QuoteInput } from "./types";

export const CITY_MAX_LENGTH = 100;
export const INVALID_POSTAL_CODE = "Informe o CEP com 8 números.";

/** Null quando algo não confere. */
export function parseDestination(value: unknown): Destination | null {
  if (typeof value !== "object" || value === null) return null;
  if (!("postalCode" in value && "city" in value && "state" in value)) {
    return null;
  }
  const { postalCode, city, state } = value;
  if (typeof postalCode !== "string" || !isValidPostalCode(postalCode)) {
    return null;
  }
  if (typeof state !== "string" || !isValidState(state)) return null;
  if (typeof city !== "string") return null;
  const name = city.trim();
  if (name === "" || name.length > CITY_MAX_LENGTH) return null;
  return { postalCode, city: name, state };
}

/** Confere o formato antes de a API ser chamada. Null quando não serve. */
export function parseQuoteInput(value: unknown): QuoteInput | null {
  if (typeof value !== "object" || value === null) return null;
  if (!("items" in value && "destination" in value)) return null;
  const items = parseItems(value.items);
  if (items === null) return null;
  if (value.destination === null) return { items, destination: null };
  const destination = parseDestination(value.destination);
  return destination && { items, destination };
}
