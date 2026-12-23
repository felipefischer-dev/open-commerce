import { z } from "zod";
import { toOneLine } from "./text.js";

/** ObjectId do Mongo, em minúsculas como o banco devolve. */
export const objectId = z
  .string("ID inválido")
  .regex(/^[0-9a-f]{24}$/i, "ID inválido")
  .transform((value) => value.toLowerCase());

export function text(label: string, min: number, max: number) {
  const required = `Informe ${label}`;
  return z
    .string(required)
    .trim()
    .min(min, required)
    .max(max, `Use até ${max} caracteres em: ${label}`);
}

/** Quebras e espaços repetidos viram um espaço só. */
export function lineOfText(label: string, min: number, max: number) {
  return text(label, min, max).overwrite(toOneLine);
}
