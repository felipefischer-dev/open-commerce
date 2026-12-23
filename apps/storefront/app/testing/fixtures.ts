import {
  CartItemStatus,
  DeliveryMethod,
  OrderStatus,
  ProductAvailability,
  STORE_THEME_COLORS,
  StoreTheme,
  TestimonialSource,
} from "@open-commerce/shared";
import type {
  CatalogImage,
  CatalogItem,
  CatalogProduct,
  CheckoutQuote,
  DeliveryOption,
  Order,
  QuotedItem,
  Store,
  Testimonial,
} from "@/lib/types";

export function image(width: number, height: number, alt = ""): CatalogImage {
  return {
    url: `/media/${width}x${height}.webp`,
    thumbUrl: `/media/${width}x${height}-sm.webp`,
    width,
    height,
    alt,
  };
}

/** Loja só com o nome: tudo que é opcional está vazio. */
export function bareStore(theme = StoreTheme.SHOWCASE): Store {
  return {
    name: "Loja da Lia",
    theme,
    colors: STORE_THEME_COLORS[theme],
    document: "",
    address: "",
    email: "",
    whatsapp: "",
    returnPolicy: "",
    legalName: "",
    tagline: "",
    intro: "",
    about: "",
    coverAlt: "",
    aboutPhotoAlt: "",
    paymentInfo: "",
    shippingInfo: "",
    logo: null,
    cover: null,
    aboutPhoto: null,
  };
}

export function fullStore(theme = StoreTheme.SHOWCASE): Store {
  return {
    ...bareStore(theme),
    document: "11222333000181",
    address: "Rua das Flores, 10",
    email: "oi@loja.com",
    whatsapp: "11987654321",
    returnPolicy: "Trocamos o tamanho em até 30 dias.",
    legalName: "Lia Souza Costura ME",
    tagline: "Costura sob medida",
    intro: "Corte e costura em Curitiba.",
    about: "Comecei em 2016.\n\nHoje somos três.",
    paymentInfo: "Pix ou cartão",
    shippingInfo: "Correios",
    cover: image(1600, 1000),
    aboutPhoto: image(1200, 800),
  };
}

export function item(
  slug: string,
  cover: CatalogImage | null = image(1200, 900),
): CatalogItem {
  return {
    slug,
    name: `Produto ${slug}`,
    summary: "",
    specs: [],
    availability: ProductAvailability.IN_STOCK,
    productionDays: 2,
    minPriceCents: 5990,
    maxPriceCents: 5990,
    soldOut: false,
    cover,
  };
}

export function items(count: number): CatalogItem[] {
  return Array.from({ length: count }, (_, index) => item(String(index + 1)));
}

export function bareProduct(): CatalogProduct {
  return {
    slug: "camiseta",
    name: "Camiseta",
    description: "",
    summary: "",
    specs: [],
    availability: ProductAvailability.IN_STOCK,
    productionDays: 0,
    options: [],
    variants: [
      { id: "v1", optionValues: [], priceCents: 5990, available: true },
    ],
    images: [],
    related: [],
  };
}

export function testimonial(
  id: string,
  fields: Partial<Testimonial> = {},
): Testimonial {
  return {
    id,
    name: `Cliente ${id}`,
    text: `Texto do depoimento ${id}.`,
    rating: null,
    source: TestimonialSource.OTHER,
    photo: null,
    ...fields,
  };
}

export function testimonials(count: number): Testimonial[] {
  return Array.from({ length: count }, (_, index) =>
    testimonial(String(index + 1)),
  );
}

/** "1" vira o identificador de 24 letras de uma variação. */
export function variantId(id: string): string {
  return id.padStart(24, "0");
}

export function quoted(
  id: string,
  fields: Partial<QuotedItem> = {},
): QuotedItem {
  return {
    slug: `produto-${id}`,
    variantId: variantId(id),
    quantity: 1,
    name: `Produto ${id}`,
    variantLabel: "",
    thumbUrl: null,
    unitPriceCents: 5990,
    status: CartItemStatus.OK,
    maxQuantity: null,
    ...fields,
  };
}

export function deliveryOption(
  fields: Partial<DeliveryOption> = {},
): DeliveryOption {
  return {
    id: "carrier:1",
    method: DeliveryMethod.CARRIER,
    name: "Correios PAC",
    description: "",
    priceCents: 2748,
    days: 7,
    ...fields,
  };
}

export function quoteOf(
  items: QuotedItem[],
  fields: Partial<CheckoutQuote> = {},
): CheckoutQuote {
  return {
    enabled: true,
    items,
    subtotalCents: 5990,
    productionDays: 3,
    deliveryOptions: [],
    carrierFailed: false,
    ...fields,
  };
}

export const TOKEN = "abcdefghijklmnopqrstuvwxyz_ABCDEFGHIJ-01234";
/** Uma hora depois do pedido de `orderOf`. */
export const EXPIRES_AT = "2026-03-10T16:00:00.000Z";

/** Pedido 1001, de 12:00 em Brasília, esperando o pagamento. */
export function orderOf(fields: Partial<Order> = {}): Order {
  return {
    number: 1001,
    status: OrderStatus.AWAITING_PAYMENT,
    cancelReason: null,
    createdAt: "2026-03-10T15:00:00.000Z",
    expiresAt: EXPIRES_AT,
    items: [
      {
        slug: "produto-1",
        name: "Produto 1",
        variantLabel: "Cor: Azul",
        thumbUrl: null,
        quantity: 2,
        unitPriceCents: 5990,
      },
    ],
    subtotalCents: 11980,
    deliveryCents: 2748,
    totalCents: 14728,
    delivery: {
      method: DeliveryMethod.CARRIER,
      name: "Correios PAC",
      description: "",
      days: 7,
    },
    productionDays: 3,
    address: {
      postalCode: "80010000",
      street: "Rua XV de Novembro",
      number: "1505",
      complement: "Apto 82",
      district: "Centro",
      city: "Curitiba",
      state: "PR",
    },
    trackingCode: "",
    paymentUrl: null,
    refunded: false,
    history: [
      {
        status: OrderStatus.AWAITING_PAYMENT,
        at: "2026-03-10T15:00:00.000Z",
      },
    ],
    ...fields,
  };
}
