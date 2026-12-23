import type {
  PhotoSize,
  ProductAvailability,
  ProductStatus,
  StoreColors,
  StoreTheme,
  TestimonialSource,
  UserRole,
} from "@open-commerce/shared";

export interface User {
  id: string;
  name: string;
  login: string;
  role: UserRole;
}

export interface AuthSession {
  token: string;
  user: User;
}

export interface ProductImage {
  id: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  alt: string;
}

export interface ProductOption {
  name: string;
  values: string[];
}

export interface ProductVariant {
  id: string;
  /** Um valor por opção, na ordem de `options`. Vazio em produto sem opções. */
  optionValues: string[];
  /** null usa o preço do produto. */
  priceCents: number | null;
  stock: number;
  active: boolean;
}

/** Uma linha da ficha, como "Material" e "Lona encerada". */
export interface ProductSpec {
  name: string;
  value: string;
}

export interface ProductPackage {
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  /** Uma linha, mostrada embaixo do nome. */
  summary: string;
  specs: ProductSpec[];
  status: ProductStatus;
  availability: ProductAvailability;
  priceCents: number;
  productionDays: number;
  package: ProductPackage | null;
  options: ProductOption[];
  variants: ProductVariant[];
  images: ProductImage[];
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductSummary {
  id: string;
  name: string;
  status: ProductStatus;
  availability: ProductAvailability;
  minPriceCents: number;
  maxPriceCents: number;
  /** null em produto sob encomenda. */
  totalStock: number | null;
  activeVariantCount: number;
  thumbUrl: string | null;
  /** Tamanho da foto original da capa. */
  coverSize: PhotoSize | null;
  updatedAt: string;
}

export interface StoreImage {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
}

export interface Store {
  /** Vazio até a primeira gravação. */
  name: string;
  theme: StoreTheme;
  colors: StoreColors;
  /** CPF ou CNPJ, sem pontuação. */
  document: string;
  address: string;
  email: string;
  /** DDD e número, só dígitos. */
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
  revision: number;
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
  visible: boolean;
  photo: TestimonialPhoto | null;
  /** Quando a loja confirmou a autorização do cliente. */
  consentedAt: string;
  createdAt: string;
}

export interface Testimonials {
  /** A seção inteira, ligada ou desligada na loja. */
  enabled: boolean;
  /** Do mais novo para o mais antigo. */
  items: Testimonial[];
}
