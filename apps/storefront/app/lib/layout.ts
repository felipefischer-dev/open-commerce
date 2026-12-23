import { ratioOf } from "@open-commerce/shared";
import type { StoreImage } from "./types";

/**
 * Quantos itens em cada linha da grade no computador: nunca um sozinho, e as
 * linhas mais cheias por último.
 */
export function rowSizes(count: number, max: number): number[] {
  if (count <= 0) return [];
  if (count <= max) return [count];
  if (count <= max * 2) {
    const first = Math.floor(count / 2);
    return [first, count - first];
  }
  return [...rowSizes(count - max, max), max];
}

/** Espaço de uma foto: largura dividida pela altura, e quanto da tela ocupa. */
export interface PhotoSlot {
  ratio: number;
  /** Largura, em centésimos da tela. */
  vw: number;
}

export interface PhotoSlots {
  phone: PhotoSlot;
  desktop: PhotoSlot;
  /** Largura da tela, em rem, em que vale o espaço do computador. */
  from?: number;
}

/**
 * Atributo `sizes`. Foto mais larga que o espaço é ampliada até a altura dele:
 * a largura desenhada passa da largura do espaço.
 */
export function photoSizes(
  image: StoreImage,
  { phone, desktop, from = 64 }: PhotoSlots,
): string {
  const width = ({ ratio, vw }: PhotoSlot) =>
    `${Math.ceil(vw * Math.max(1, ratioOf(image) / ratio))}vw`;
  return `(min-width: ${from}rem) ${width(desktop)}, ${width(phone)}`;
}

export type PhotoShape = "tall" | "square" | "wide";

/** Formato comum da grade, pela foto do meio: corta o mínimo na maioria. */
export function gridShape(images: readonly (StoreImage | null)[]): PhotoShape {
  const ratios = images
    .filter((image) => image !== null)
    .map(ratioOf)
    .sort((a, b) => a - b);
  const middle = ratios[Math.floor(ratios.length / 2)] ?? 1;
  if (middle < 0.9) return "tall";
  return middle < 1.25 ? "square" : "wide";
}

/** Parágrafos separados por linha em branco; vazio não vira parágrafo. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}
