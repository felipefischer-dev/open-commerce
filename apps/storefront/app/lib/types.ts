import type {
  CartItemStatus,
  DeliveryMethod,
  OrderCancelReason,
  OrderStatus,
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

/** O que o carrinho guarda. Nome, preço e estoque vêm sempre do orçamento. */
export interface CartItem {
  slug: string;
  variantId: string;
  quantity: number;
}

export interface Destination {
  /** Só os dígitos. */
  postalCode: string;
  city: string;
  state: string;
}

export interface QuoteInput {
  items: readonly CartItem[];
  /** null: só dá para saber da retirada. */
  destination: Destination | null;
}

export interface QuotedItem extends CartItem {
  /** Vazio quando o produto saiu da loja. */
  name: string;
  /** "Cor: Azul, Tamanho: P"; vazio sem opções. */
  variantLabel: string;
  thumbUrl: string | null;
  unitPriceCents: number;
  status: CartItemStatus;
  /** Só quando não há o bastante. */
  maxQuantity: number | null;
}

export interface DeliveryOption {
  id: string;
  method: DeliveryMethod;
  name: string;
  description: string;
  /** null: combinado direto com a loja. */
  priceCents: number | null;
  /** Prazo da entrega, depois da produção; null: a combinar. */
  days: number | null;
}

export interface CheckoutQuote {
  /** Falso: a loja ainda não fecha pedidos pelo site. */
  enabled: boolean;
  /** Na ordem pedida. */
  items: QuotedItem[];
  /** Só os itens sem problema. */
  subtotalCents: number;
  /** O maior prazo entre os itens sem problema. */
  productionDays: number;
  deliveryOptions: DeliveryOption[];
  carrierFailed: boolean;
}

export interface PostalAddress {
  /** Vazios em cidade de CEP único. */
  street: string;
  district: string;
  city: string;
  state: string;
}

export interface OrderAddress extends Destination {
  street: string;
  number: string;
  complement: string;
  district: string;
}

export interface OrderInput {
  idempotencyKey: string;
  /** Com o preço que a pessoa viu: a API recusa se mudou. */
  items: (CartItem & { unitPriceCents: number })[];
  customer: {
    name: string;
    email: string;
    phone: string;
    /** Vazio quando a entrega não precisa. */
    document: string;
  };
  deliveryOptionId: string;
  deliveryPriceCents: number | null;
  /** null: retirada. */
  address: OrderAddress | null;
  note: string;
}

export interface PlacedOrder {
  token: string;
  number: number;
  /** null: a página de pagamento não abriu, e o pedido vale assim mesmo. */
  paymentUrl: string | null;
}

export interface OrderItem {
  name: string;
  variantLabel: string;
  thumbUrl: string | null;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  number: number;
  status: OrderStatus;
  cancelReason: OrderCancelReason | null;
  createdAt: string;
  /** Só enquanto espera o pagamento. */
  expiresAt: string | null;
  items: (OrderItem & { slug: string })[];
  subtotalCents: number;
  /** null: combinada com a loja, fora do total. */
  deliveryCents: number | null;
  totalCents: number;
  delivery: Pick<DeliveryOption, "method" | "name" | "description" | "days">;
  productionDays: number;
  address: OrderAddress | null;
  trackingCode: string;
  paymentUrl: string | null;
  /** O dinheiro foi devolvido. */
  refunded: boolean;
  history: { status: OrderStatus; at: string }[];
}

/** O pedido com a hora do servidor: o relógio do aparelho pode estar errado. */
export interface OrderReading {
  /** null: não deu para ler agora. */
  order: Order | null;
  now: number;
}
