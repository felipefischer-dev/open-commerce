import {
  coverOpens,
  openingProduct,
  ratioOf,
  secondProduct,
} from "@open-commerce/shared";
import { storeName } from "./store";
import type { CatalogItem, Store, StoreImage, Testimonial } from "./types";

export interface OpeningPhoto {
  image: StoreImage;
  alt: string;
  /** Produto da foto; null quando ela é da loja. */
  slug: string | null;
}

function photoOf(item: CatalogItem | undefined): OpeningPhoto | null {
  if (!item?.cover) return null;
  const { cover, name, slug } = item;
  return { image: cover, alt: cover.alt || name, slug };
}

/** Foto que abre a loja. Null: a abertura é só letra. */
export function opening(
  store: Pick<Store, "cover" | "coverAlt">,
  items: readonly CatalogItem[],
): OpeningPhoto | null {
  if (store.cover && coverOpens(store.cover)) {
    return { image: store.cover, alt: store.coverAlt, slug: null };
  }
  return photoOf(openingProduct(items));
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
  /** Na ordem da API, que sorteia a cada visita. */
  testimonials: Testimonial[];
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

export function homeView(
  store: Store,
  { items, total }: Pick<HomeData, "items" | "total">,
): HomeView {
  const photo = opening(store, items);
  const [first] = items;
  const single = total === 1 && first ? first : null;
  const opener = items.find(({ slug }) => slug === photo?.slug);
  return {
    title: store.tagline || storeName(store),
    photo,
    second: single || !photo ? null : photoOf(secondProduct(items, opener)),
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
