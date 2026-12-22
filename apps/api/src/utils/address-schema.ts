import {
  isValidPostalCode,
  isValidState,
  normalizePostalCode,
} from "@open-commerce/shared";
import { z } from "zod";

export const CITY_MAX_LENGTH = 100;

export const postalCode = z
  .string("Informe o CEP")
  .transform(normalizePostalCode)
  .refine(isValidPostalCode, "Informe o CEP com 8 números");

export const state = z
  .string("Informe o estado")
  .trim()
  .toUpperCase()
  .refine(isValidState, "Informe a sigla do estado, como PR");
