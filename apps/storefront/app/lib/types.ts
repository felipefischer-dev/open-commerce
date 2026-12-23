import type {
  ProductAvailability,
  StoreColors,
  StoreTheme,
} from "@open-commerce/shared";

export interface Store {
  /** Vazio até a primeira gravação no painel. */
  name: string;
  theme: StoreTheme;
  colors: StoreColors;
  document: string;
  address: string;
  email: string;
  whatsapp: string;
  returnPolicy: string;
}

export interface CatalogImage {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  alt: string;
}

export interface CatalogItem {
  slug: string;
  name: string;
  availability: ProductAvailability;
  minPriceCents: number;
  maxPriceCents: number;
  soldOut: boolean;
  cover: CatalogImage | null;
}

export interface CatalogPage {
  items: CatalogItem[];
  page: number;
  pageCount: number;
}

export interface CatalogVariant {
  id: string;
  /** Um valor por opção, na ordem de `options`. */
  optionValues: string[];
  priceCents: number;
  available: boolean;
}

export interface CatalogOption {
  name: string;
  values: string[];
}

export interface CatalogProduct {
  slug: string;
  name: string;
  description: string;
  availability: ProductAvailability;
  productionDays: number;
  options: CatalogOption[];
  variants: CatalogVariant[];
  images: CatalogImage[];
}
