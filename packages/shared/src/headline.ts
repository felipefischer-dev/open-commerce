import { StoreTheme } from "./store-theme.js";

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
