/** Contas de cor puras: contraste da WCAG e tons em OKLCH. */

export interface Oklch {
  /** Claridade, de 0 (preto) a 1 (branco). */
  l: number;
  /** Croma: 0 é cinza. */
  c: number;
  /** Matiz, em radianos. */
  h: number;
}

type Rgb = readonly [number, number, number];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const LIGHTNESS_STEP = 0.005;

export function isHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

/** Canais lineares, de 0 a 1. */
function toLinear(hex: string): Rgb {
  if (!isHexColor(hex)) throw new Error(`Cor inválida: ${hex}`);
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

function toHex(rgb: Rgb): string {
  const channels = rgb.map((value) => {
    const clamped = Math.min(1, Math.max(0, value));
    const encoded =
      clamped <= 0.0031308
        ? clamped * 12.92
        : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return Math.round(encoded * 255)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function luminance(hex: string): number {
  const [r, g, b] = toLinear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Razão de contraste da WCAG, de 1 a 21. */
export function contrastRatio(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

export function toOklch(hex: string): Oklch {
  const [r, g, b] = toLinear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const labA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const labB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    c: Math.hypot(labA, labB),
    h: Math.atan2(labB, labA),
  };
}

function oklchToLinear({ l, c, h }: Oklch): Rgb {
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ];
}

function fitsInSrgb(rgb: Rgb): boolean {
  return rgb.every((value) => value >= -0.0001 && value <= 1.0001);
}

/** Sem espaço no sRGB, perde croma e mantém a claridade e o matiz. */
export function fromOklch({ l, c, h }: Oklch): string {
  if (l <= 0) return "#000000";
  if (l >= 1) return "#ffffff";
  const full = oklchToLinear({ l, c, h });
  if (fitsInSrgb(full)) return toHex(full);

  let inside = 0;
  let outside = c;
  for (let step = 0; step < 20; step += 1) {
    const middle = (inside + outside) / 2;
    if (fitsInSrgb(oklchToLinear({ l, c: middle, h }))) inside = middle;
    else outside = middle;
  }
  return toHex(oklchToLinear({ l, c: inside, h }));
}

/** Tom mais próximo de `hex`, no mesmo matiz, com o contraste pedido. */
export function nearestShade(
  hex: string,
  against: string,
  minRatio: number,
): string {
  return (
    findShade(hex, (shade) => contrastRatio(shade, against) >= minRatio) ??
    bestTextOn(against)
  );
}

/** Tom mais próximo de `hex`, no mesmo matiz, que `accepts` aprova. */
export function findShade(
  hex: string,
  accepts: (shade: string) => boolean,
): string | null {
  if (accepts(hex)) return hex;
  const { l, c, h } = toOklch(hex);
  for (
    let distance = LIGHTNESS_STEP;
    distance <= 1;
    distance += LIGHTNESS_STEP
  ) {
    for (const lightness of [l - distance, l + distance]) {
      const shade = fromOklch({ l: lightness, c, h });
      if (accepts(shade)) return shade;
    }
  }
  return null;
}

/** Preto ou branco, o que tiver mais contraste. Nunca fica abaixo de 4,5:1. */
export function bestTextOn(background: string): string {
  return contrastRatio("#000000", background) >=
    contrastRatio("#ffffff", background)
    ? "#000000"
    : "#ffffff";
}
