import {
  bestTextOn,
  contrastRatio,
  fromOklch,
  nearestShade,
  toOklch,
} from "./color.js";

/** Aparência da loja: cada tema monta a página de um jeito. */
export enum StoreTheme {
  SHOWCASE = "showcase",
  WORKBENCH = "workbench",
  LABEL = "label",
}

export const STORE_THEME_LABELS: Record<StoreTheme, string> = {
  [StoreTheme.SHOWCASE]: "Vitrine",
  [StoreTheme.WORKBENCH]: "Bancada",
  [StoreTheme.LABEL]: "Rótulo",
};

/** As cores que a pessoa escolhe. O resto sai daqui. */
export interface StoreColors {
  /** Cor da marca: botões, seleção e áreas grandes, conforme o tema. */
  primary: string;
  background: string;
}

export const STORE_THEME_COLORS: Record<StoreTheme, StoreColors> = {
  [StoreTheme.SHOWCASE]: { primary: "#1f4a3d", background: "#ffffff" },
  [StoreTheme.WORKBENCH]: { primary: "#23475c", background: "#ffffff" },
  [StoreTheme.LABEL]: { primary: "#f5b521", background: "#ffffff" },
};

interface ThemeShape {
  fontSans: string;
  fontDisplay: string;
  radius: string;
  /** Proporção das fotos na lista. */
  photoRatio: string;
  /** Quanto do matiz da marca entra no texto. */
  textChroma: number;
}

// As fontes "Fallback" são do sistema, ajustadas para ocupar o mesmo espaço.
const HANKEN =
  '"Hanken Grotesk Variable", "Hanken Fallback", ui-sans-serif, system-ui, sans-serif';
const LITERATA =
  '"Literata Variable", "Literata Fallback", ui-serif, Georgia, serif';

const THEME_SHAPES: Record<StoreTheme, ThemeShape> = {
  [StoreTheme.SHOWCASE]: {
    fontSans: HANKEN,
    fontDisplay: HANKEN,
    radius: "0.25rem",
    photoRatio: "4 / 5",
    textChroma: 0.006,
  },
  [StoreTheme.WORKBENCH]: {
    fontSans: LITERATA,
    fontDisplay: LITERATA,
    radius: "0rem",
    photoRatio: "3 / 2",
    textChroma: 0.014,
  },
  [StoreTheme.LABEL]: {
    fontSans:
      '"Sofia Sans Variable", "Sofia Fallback", ui-sans-serif, system-ui, sans-serif',
    fontDisplay:
      '"Sofia Sans Extra Condensed Variable", "Sofia Condensed Fallback", Impact, sans-serif',
    radius: "1rem",
    photoRatio: "4 / 5",
    textChroma: 0.035,
  },
};

export interface StorePalette {
  background: string;
  foreground: string;
  card: string;
  /** Painel discreto, com um toque da marca. */
  surface: string;
  muted: string;
  mutedForeground: string;
  /** A cor escolhida, para áreas grandes. */
  brand: string;
  brandForeground: string;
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

/** Abaixo disso o fundo é neutro e o matiz vem da marca. */
const NEUTRAL_CHROMA = 0.02;

/** Escuro ou claro, com um toque de matiz; puro quando faltar contraste. */
function textColor(background: string, hueFrom: string, chroma: number) {
  const pure = bestTextOn(background);
  const { c, h } = toOklch(hueFrom);
  const tinted = fromOklch({
    l: pure === "#000000" ? 0.22 : 0.97,
    c: Math.min(c, chroma),
    h,
  });
  return contrastRatio(tinted, background) >= 7 ? tinted : pure;
}

/** O tom mais suave que ainda lê bem em todos os fundos. */
function secondaryText(
  foreground: string,
  background: string,
  others: readonly string[],
): string {
  const toBackground = toOklch(background).l > toOklch(foreground).l ? 1 : -1;
  let chosen = foreground;
  for (let step = 1; step < 100; step += 1) {
    const softer = lighten(foreground, toBackground * step * 0.01);
    if (contrastRatio(softer, background) < 5.5) break;
    if (others.some((other) => contrastRatio(softer, other) < TEXT_RATIO)) {
      break;
    }
    chosen = softer;
  }
  return chosen;
}

/** Perto do preto o olho distingue menos: o passo precisa ser maior. */
function stepFor(background: string, step: number): number {
  return step * (1 + Math.max(0, 0.5 - toOklch(background).l) * 4);
}

/** Em fundo médio, aproximar do texto tiraria o contraste: afasta. */
function surfaceColor(
  background: string,
  foreground: string,
  hueFrom: string,
  towardText: number,
): string {
  const { l } = toOklch(background);
  const { c, h } = toOklch(hueFrom);
  const step = towardText * stepFor(background, 0.055);
  const chroma = Math.min(c, hueFrom === background ? c : 0.006);
  const closer = fromOklch({ l: l + step, c: chroma, h });
  return contrastRatio(closer, foreground) >= 5.5
    ? closer
    : fromOklch({ l: l - step, c: chroma, h });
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
export function storePalette(
  theme: StoreTheme,
  { primary: brand, background }: StoreColors,
): StorePalette {
  const { textChroma } = THEME_SHAPES[theme];
  const neutral = toOklch(background).c < NEUTRAL_CHROMA;
  const hueFrom = neutral ? brand : background;
  const foreground = textColor(background, hueFrom, textChroma);
  const towardText = toOklch(foreground).l < toOklch(background).l ? -1 : 1;
  // Afasta-se do texto, então o contraste sobre ele nunca cai.
  const card = lighten(background, -towardText * 0.03);
  const surface = surfaceColor(background, foreground, hueFrom, towardText);
  // No Rótulo a marca pinta a página; o botão precisa sobressair dela.
  const primary = theme === StoreTheme.LABEL ? foreground : brand;
  const primaryForeground = bestTextOn(primary);
  const primaryBorder = nearestShade(
    nearestShade(primary, background, SHAPE_RATIO),
    surface,
    SHAPE_RATIO,
  );
  const brandText = bestTextOn(brand);
  return {
    background,
    foreground,
    card,
    surface,
    muted: lighten(background, towardText * 0.04),
    mutedForeground: secondaryText(foreground, background, [card, surface]),
    brand,
    brandForeground:
      brandText === "#ffffff" ? brandText : textColor(brand, brand, textChroma),
    primary,
    primaryForeground,
    primaryHover: hoverColor(primary, primaryForeground),
    primaryBorder,
    border: lighten(background, towardText * stepFor(background, 0.1)),
    input: nearestShade(background, background, SHAPE_RATIO),
    ring: primaryBorder,
    destructive: nearestShade(DESTRUCTIVE, background, TEXT_RATIO),
    success: nearestShade(SUCCESS, background, TEXT_RATIO),
  };
}

/** Tom que se destaca do fundo, ou null se a cor escolhida já se destaca. */
export function suggestPrimary(
  theme: StoreTheme,
  { primary, background }: StoreColors,
): string | null {
  // Lá os botões usam a cor do texto.
  if (theme === StoreTheme.LABEL) return null;
  const shade = nearestShade(primary, background, SHAPE_RATIO);
  return shade === primary ? null : shade;
}

/** Variáveis de CSS do tema, para a loja e para a prévia no painel. */
export function storeStyle(
  theme: StoreTheme,
  colors: StoreColors,
): Record<`--${string}`, string> {
  const palette = storePalette(theme, colors);
  const shape = THEME_SHAPES[theme];
  return {
    "--background": palette.background,
    "--foreground": palette.foreground,
    "--card": palette.card,
    "--surface": palette.surface,
    "--muted": palette.muted,
    "--muted-foreground": palette.mutedForeground,
    "--brand": palette.brand,
    "--brand-foreground": palette.brandForeground,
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
    "--font-sans": shape.fontSans,
    "--font-display": shape.fontDisplay,
    "--photo-ratio": shape.photoRatio,
  };
}
