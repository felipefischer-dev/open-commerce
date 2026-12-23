/** Quais fotos abrem a loja. A loja e a prévia do painel usam as mesmas regras. */

import { STORE_COVER_MIN_WIDTH } from "./store.js";

export interface PhotoSize {
  width: number;
  height: number;
}

interface WithCover {
  cover: PhotoSize | null;
}

const PRODUCT_MIN_WIDTH = 800;
/** A foto de apoio ocupa menos espaço que a principal, e é larga. */
const SECOND_MIN_WIDTH = 600;
export const OPENING_SECOND_RATIO = 1.6;

export function ratioOf({ width, height }: PhotoSize): number {
  return width / height;
}

/** "cover" só se pelo menos metade da foto continua à vista em toda tela. */
export function photoFit(
  image: PhotoSize,
  ...slotRatios: number[]
): "cover" | "contain" {
  const visible = slotRatios.map((slotRatio) => {
    const relative = ratioOf(image) / slotRatio;
    return Math.min(relative, 1 / relative);
  });
  return Math.min(...visible) >= 0.5 ? "cover" : "contain";
}

export function coverOpens(cover: PhotoSize | null): boolean {
  return cover !== null && cover.width >= STORE_COVER_MIN_WIDTH;
}

function opensWell(cover: PhotoSize | null, minWidth: number): boolean {
  if (!cover || cover.width < minWidth) return false;
  const ratio = ratioOf(cover);
  return ratio >= 0.6 && ratio <= 1.9;
}

/** Produto cuja foto abre a loja quando ela não tem capa. */
export function openingProduct<T extends WithCover>(
  items: readonly T[],
): T | undefined {
  return items.find(({ cover }) => opensWell(cover, PRODUCT_MIN_WIDTH));
}

/** Outro produto, com a foto que acompanha a principal. */
export function secondProduct<T extends WithCover>(
  items: readonly T[],
  opener: T | undefined,
): T | undefined {
  return items.find(
    (item) =>
      item !== opener &&
      opensWell(item.cover, SECOND_MIN_WIDTH) &&
      item.cover !== null &&
      photoFit(item.cover, OPENING_SECOND_RATIO) === "cover",
  );
}
