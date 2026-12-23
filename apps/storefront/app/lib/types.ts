import type {
  ProductAvailability,
  StoreColors,
  StoreTheme,
  TestimonialSource,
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
  /** Razão social ou nome completo. */
  legalName: string;
  /** Frase de abertura. */
  tagline: string;
  /** Texto de apoio da abertura. */
  intro: string;
  /** História da loja. */
  about: string;
  coverAlt: string;
  aboutPhotoAlt: string;
  paymentInfo: string;
  shippingInfo: string;
  logo: StoreImage | null;
  cover: StoreImage | null;
  aboutPhoto: StoreImage | null;
}

export interface StoreImage {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
}

export interface CatalogImage extends StoreImage {
  alt: string;
}

export interface ProductSpec {
  name: string;
  value: string;
}

export interface CatalogItem {
  slug: string;
  name: string;
  summary: string;
  /** Só as primeiras linhas da ficha. */
  specs: ProductSpec[];
  availability: ProductAvailability;
  productionDays: number;
  minPriceCents: number;
  maxPriceCents: number;
  soldOut: boolean;
  cover: CatalogImage | null;
}

export interface CatalogPage {
  items: CatalogItem[];
  page: number;
  pageCount: number;
  /** Produtos do filtro pedido, em todas as páginas. */
  total: number;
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
  summary: string;
  specs: ProductSpec[];
  availability: ProductAvailability;
  productionDays: number;
  options: CatalogOption[];
  variants: CatalogVariant[];
  images: CatalogImage[];
  /** Outros produtos publicados com foto, do mais novo ao mais antigo. */
  related: CatalogItem[];
}

export interface TestimonialPhoto {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
}

export interface Testimonial {
  id: string;
  name: string;
  text: string;
  /** null quando o cliente não deu nota. */
  rating: number | null;
  source: TestimonialSource;
  photo: TestimonialPhoto | null;
}
