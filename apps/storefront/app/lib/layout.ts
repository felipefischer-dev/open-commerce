import { StoreTheme } from "@open-commerce/shared";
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

/** "cover" só se pelo menos metade da foto continua à vista em toda tela. */
export function photoFit(
  image: StoreImage,
  ...slotRatios: number[]
): "cover" | "contain" {
  const visible = slotRatios.map((slotRatio) => {
    const relative = ratioOf(image) / slotRatio;
    return Math.min(relative, 1 / relative);
  });
  return Math.min(...visible) >= 0.5 ? "cover" : "contain";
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

/**
 * Largura das letras de título de cada tema, em em: a maior de cada grupo, para
 * a conta nunca ficar abaixo da palavra de verdade.
 */
const LETTERS: Record<
  StoreTheme,
  Record<"narrow" | "half" | "normal" | "capital" | "wide", number>
> = {
  [StoreTheme.SHOWCASE]: {
    narrow: 0.28,
    half: 0.42,
    normal: 0.6,
    capital: 0.78,
    wide: 0.97,
  },
  [StoreTheme.WORKBENCH]: {
    narrow: 0.41,
    half: 0.49,
    normal: 0.68,
    capital: 0.84,
    wide: 1.08,
  },
  [StoreTheme.LABEL]: {
    narrow: 0.24,
    half: 0.3,
    normal: 0.42,
    capital: 0.47,
    wide: 0.61,
  },
};

/** Largura, em em, da palavra mais larga do título. */
export function widestWord(text: string, theme: StoreTheme): number {
  const { narrow, half, normal, capital, wide } = LETTERS[theme];
  const letter = (char: string) => {
    if (/[iíjlI.,:;!'|]/.test(char)) return narrow;
    if (/[frt-]/.test(char)) return half;
    if (/[mwMW]/.test(char)) return wide;
    // Emoji e outras escritas vêm de fontes do sistema, mais largas.
    if (
      /[^\p{Script=Latin}\p{Script=Common}]|\p{Extended_Pictographic}/u.test(
        char,
      )
    ) {
      return 1.4;
    }
    return /[\p{Lu}&]/u.test(char) ? capital : normal;
  };
  const widths = text
    .split(/\s+|(?<=-)/)
    .map((word) => [...word].reduce((sum, char) => sum + letter(char), 0));
  return Math.max(1, Math.round(Math.max(...widths) * 100) / 100);
}

/** Parágrafos separados por linha em branco; vazio não vira parágrafo. */
export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
}
