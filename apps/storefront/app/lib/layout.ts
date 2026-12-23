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

export function ratioOf({ width, height }: StoreImage): number {
  return width / height;
}

/** "cover" só se pelo menos metade da foto continua à vista. */
export function photoFit(
  image: StoreImage,
  slotRatio: number,
): "cover" | "contain" {
  const relative = ratioOf(image) / slotRatio;
  return Math.min(relative, 1 / relative) >= 0.5 ? "cover" : "contain";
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

export type HeadlineStep = 0 | 1 | 2 | 3;

/** Maior texto e maior palavra que cabem em cada degrau, do maior ao menor. */
const HEADLINE_LIMITS = [
  { step: 0, text: 26, word: 11 },
  { step: 1, text: 48, word: 14 },
  { step: 2, text: 64, word: 17 },
] as const;

/** Degrau do título: frase curta fica enorme, frase longa ainda compõe. */
export function headlineSize(text: string): HeadlineStep {
  const word = Math.max(...text.split(/\s+/).map((part) => part.length));
  const fit = HEADLINE_LIMITS.find(
    (limit) => text.length <= limit.text && word <= limit.word,
  );
  return fit?.step ?? 3;
}

/** Parágrafos separados por linha em branco; vazio não vira parágrafo. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}
