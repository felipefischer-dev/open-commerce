import {
  bestTextOn,
  contrastRatio,
  fromOklch,
  nearestShade,
  toOklch,
} from "./color.js";

/** Aparência da loja. */
export enum StoreTheme {
  ESSENTIAL = "essential",
  ATELIER = "atelier",
  MARKET = "market",
}

export const STORE_THEME_LABELS: Record<StoreTheme, string> = {
  [StoreTheme.ESSENTIAL]: "Essencial",
  [StoreTheme.ATELIER]: "Ateliê",
  [StoreTheme.MARKET]: "Feira",
};

/** As cores que a pessoa escolhe. O resto sai daqui. */
export interface StoreColors {
  /** Botões e seleção. */
  primary: string;
  background: string;
}

export const STORE_THEME_COLORS: Record<StoreTheme, StoreColors> = {
  [StoreTheme.ESSENTIAL]: { primary: "#1e3a5f", background: "#ffffff" },
  [StoreTheme.ATELIER]: { primary: "#2f5d46", background: "#eef1ec" },
  [StoreTheme.MARKET]: { primary: "#1f3fd6", background: "#ffffff" },
};

interface ThemeShape {
  fontDisplay: string;
  radius: string;
  /** Proporção das fotos na lista. */
  photoRatio: string;
}

const SANS = '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif';

const THEME_SHAPES: Record<StoreTheme, ThemeShape> = {
  [StoreTheme.ESSENTIAL]: {
    fontDisplay: SANS,
    radius: "0.5rem",
    photoRatio: "1 / 1",
  },
  [StoreTheme.ATELIER]: {
    fontDisplay: '"Newsreader Variable", ui-serif, Georgia, serif',
    radius: "0rem",
    photoRatio: "4 / 5",
  },
  [StoreTheme.MARKET]: {
    fontDisplay: '"Bricolage Grotesque Variable", ui-sans-serif, sans-serif',
    radius: "1rem",
    photoRatio: "1 / 1",
  },
};

export interface StorePalette {
  background: string;
  foreground: string;
  card: string;
  muted: string;
  mutedForeground: string;
  primary: string;
  primaryForeground: string;
  primaryHover: string;
  /** Contorno do botão: aparece quando a cor dele some no fundo. */
  primaryBorder: string;
  border: string;
  input: string;
  ring: string;
  destructive: string;
  success: string;
}

const TEXT_RATIO = 4.5;
const SHAPE_RATIO = 3;
/** Fixas: a pessoa não escolhe. Só a claridade acompanha o fundo. */
const DESTRUCTIVE = "#b3261e";
const SUCCESS = "#1d6b45";

function lighten(hex: string, amount: number): string {
  const { l, c, h } = toOklch(hex);
  return fromOklch({ l: l + amount, c, h });
}

/** Texto com um toque do matiz do fundo; puro quando faltar contraste. */
function textColor(background: string): string {
  const pure = bestTextOn(background);
  const { c, h } = toOklch(background);
  const tinted = fromOklch({
    l: pure === "#000000" ? 0.22 : 0.97,
    c: Math.min(c, 0.02),
    h,
  });
  return contrastRatio(tinted, background) >= 7 ? tinted : pure;
}

/** O tom mais suave que ainda lê bem. Em fundo médio, é a cor do texto. */
function secondaryText(foreground: string, background: string): string {
  const toBackground = toOklch(background).l > toOklch(foreground).l ? 1 : -1;
  let chosen = foreground;
  for (let step = 1; step < 100; step += 1) {
    const softer = lighten(foreground, toBackground * step * 0.01);
    if (contrastRatio(softer, background) < 5.5) break;
    chosen = softer;
  }
  return chosen;
}

/** Afasta o botão do texto dele; no preto e no branco puros, aproxima. */
function hoverColor(primary: string, text: string): string {
  const { l } = toOklch(primary);
  const away = text === "#ffffff" ? -0.06 : 0.06;
  const hasRoom = l + away > 0.12 && l + away < 0.99;
  const moved = lighten(primary, hasRoom ? away : -away * 2);
  return contrastRatio(moved, text) >= TEXT_RATIO ? moved : primary;
}

/** Todas as cores da loja. Nenhuma escolha deixa o texto ilegível. */
export function storePalette({
  primary,
  background,
}: StoreColors): StorePalette {
  const foreground = textColor(background);
  const primaryForeground = bestTextOn(primary);
  const towardText = toOklch(foreground).l < toOklch(background).l ? -1 : 1;
  const primaryBorder = nearestShade(primary, background, SHAPE_RATIO);
  return {
    background,
    foreground,
    // Afasta-se do texto, então o contraste sobre ele nunca cai.
    card: lighten(background, -towardText * 0.03),
    muted: lighten(background, towardText * 0.04),
    mutedForeground: secondaryText(foreground, background),
    primary,
    primaryForeground,
    primaryHover: hoverColor(primary, primaryForeground),
    primaryBorder,
    border: lighten(background, towardText * 0.1),
    input: nearestShade(background, background, SHAPE_RATIO),
    ring: primaryBorder,
    destructive: nearestShade(DESTRUCTIVE, background, TEXT_RATIO),
    success: nearestShade(SUCCESS, background, TEXT_RATIO),
  };
}

/** Tom que se destaca do fundo, ou null se a cor escolhida já se destaca. */
export function suggestPrimary({
  primary,
  background,
}: StoreColors): string | null {
  const shade = nearestShade(primary, background, SHAPE_RATIO);
  return shade === primary ? null : shade;
}

/** Variáveis de CSS do tema, para a loja e para a prévia no painel. */
export function storeStyle(
  theme: StoreTheme,
  colors: StoreColors,
): Record<`--${string}`, string> {
  const palette = storePalette(colors);
  const shape = THEME_SHAPES[theme];
  return {
    "--background": palette.background,
    "--foreground": palette.foreground,
    "--card": palette.card,
    "--muted": palette.muted,
    "--muted-foreground": palette.mutedForeground,
    "--primary": palette.primary,
    "--primary-foreground": palette.primaryForeground,
    "--primary-hover": palette.primaryHover,
    "--primary-border": palette.primaryBorder,
    "--border": palette.border,
    "--input": palette.input,
    "--ring": palette.ring,
    "--destructive": palette.destructive,
    "--success": palette.success,
    "--radius": shape.radius,
    "--font-display": shape.fontDisplay,
    "--photo-ratio": shape.photoRatio,
  };
}
