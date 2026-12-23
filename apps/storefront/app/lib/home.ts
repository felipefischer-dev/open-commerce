import { STORE_COVER_MIN_WIDTH } from "@open-commerce/shared";
import { photoFit, ratioOf } from "./layout";
import { storeName } from "./store";
import type { CatalogItem, Store, StoreImage } from "./types";

const PRODUCT_MIN_WIDTH = 800;
/** A foto de apoio ocupa menos espaço que a principal, e é larga. */
const SECOND_MIN_WIDTH = 600;
export const SECOND_RATIO = 1.6;

export interface OpeningPhoto {
  image: StoreImage;
  alt: string;
  /** Produto da foto; null quando ela é da loja. */
  slug: string | null;
}

function opensWell(image: StoreImage, minWidth: number): boolean {
  const ratio = ratioOf(image);
  return image.width >= minWidth && ratio >= 0.6 && ratio <= 1.9;
}

function productPhoto(
  items: readonly CatalogItem[],
  minWidth: number,
): OpeningPhoto | null {
  for (const { cover, name, slug } of items) {
    if (cover && opensWell(cover, minWidth)) {
      return { image: cover, alt: cover.alt || name, slug };
    }
  }
  return null;
}

/** Foto que abre a loja. Null: a abertura é só letra. */
export function opening(
  store: Pick<Store, "cover" | "coverAlt">,
  items: readonly CatalogItem[],
): OpeningPhoto | null {
  if (store.cover && store.cover.width >= STORE_COVER_MIN_WIDTH) {
    return { image: store.cover, alt: store.coverAlt, slug: null };
  }
  return productPhoto(items, PRODUCT_MIN_WIDTH);
}

/** A capa deitada é ambiente e enche o espaço; produto só se corta pouco. */
export function fillsOpening({ image, slug }: OpeningPhoto): boolean {
  return slug === null && ratioOf(image) >= 1;
}

/** A foto que abriu a página não volta logo em seguida: vai para o fim. */
export function openedLast(
  items: readonly CatalogItem[],
  photos: readonly (OpeningPhoto | null)[],
): CatalogItem[] {
  const opened = new Set(photos.map((photo) => photo?.slug));
  return [
    ...items.filter((item) => !opened.has(item.slug)),
    ...items.filter((item) => opened.has(item.slug)),
  ];
}

export interface HomeData {
  /** Do mais novo ao mais antigo; com foto, se algum tiver. */
  items: CatalogItem[];
  /** Todos os produtos à venda, com ou sem foto. */
  total: number;
}

export interface HomeView {
  title: string;
  photo: OpeningPhoto | null;
  /** Foto de outro produto, para acompanhar a principal. */
  second: OpeningPhoto | null;
  /** O único produto da loja. */
  single: CatalogItem | null;
  /** O único produto já está na foto de abertura: não aparece de novo. */
  singleOpens: boolean;
  /** Sem produtos, não há para onde ir. */
  action: { to: string; label: string } | null;
}

export function homeView(store: Store, { items, total }: HomeData): HomeView {
  const photo = opening(store, items);
  const [first] = items;
  const single = total === 1 && first ? first : null;
  const others = items.filter(
    ({ slug, cover }) =>
      slug !== photo?.slug &&
      cover !== null &&
      photoFit(cover, SECOND_RATIO) === "cover",
  );
  return {
    title: store.tagline || storeName(store),
    photo,
    second: single || !photo ? null : productPhoto(others, SECOND_MIN_WIDTH),
    single,
    singleOpens: single !== null && photo?.slug === single.slug,
    action: first
      ? {
          to: single ? `/produtos/${single.slug}` : "/produtos",
          label: single ? "Ver o produto" : "Ver os produtos",
        }
      : null,
  };
}
