import {
  CartItemStatus,
  DELIVERY_METHOD_LABELS,
  DeliveryMethod,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import { paymentConfig } from "../../infra/env.js";
import { createIpThrottle } from "../../internal/ip-throttle.js";
import {
  createPostalCodeLookup,
  type PostalAddress,
} from "../../internal/postal-code.js";
import { type Product, ProductModel } from "../../models/product.model.js";
import { mediaUrls } from "../../utils/media.js";
import { slugify } from "../../utils/text.js";
import {
  type DeliverySettingsDto,
  DeliverySettingsService,
} from "../delivery-settings/delivery-settings.service.js";
import { StoreService } from "../store/store.service.js";
import type {
  CartItemInput,
  DestinationInput,
  QuoteInput,
} from "./checkout.schema.js";

const lookupPostalCode = createPostalCodeLookup();
const countAddressSearch = createIpThrottle({
  windowMs: 15 * 60_000,
  max: 60,
  message:
    "Muitas buscas de CEP deste endereço. Preencha à mão ou tente mais tarde.",
});

export interface CheckoutItemDto {
  slug: string;
  variantId: string;
  name: string;
  /** "Cor: Azul, Tamanho: P"; vazio sem opções. */
  variantLabel: string;
  thumbUrl: string | null;
  quantity: number;
  unitPriceCents: number;
  status: CartItemStatus;
  /** Só em NOT_ENOUGH. */
  maxQuantity: number | null;
}

export interface DeliveryOptionDto {
  /** "pickup", "courier_arranged", "courier:<tierId>". */
  id: string;
  method: DeliveryMethod;
  name: string;
  description: string;
  /** null: combinado direto com a loja. */
  priceCents: number | null;
  /** Prazo da entrega, depois da produção; null: a combinar. */
  days: number | null;
}

export interface CheckoutQuoteDto {
  /** Falso: a loja ainda não fecha pedidos pelo site. */
  enabled: boolean;
  items: CheckoutItemDto[];
  /** Só os itens OK. */
  subtotalCents: number;
  /** O maior prazo entre os itens OK. */
  productionDays: number;
  deliveryOptions: DeliveryOptionDto[];
}

/** Item conferido, com o que o pedido grava e a resposta pública não mostra. */
export interface PricedItem {
  item: CheckoutItemDto;
  productId: string;
  reserved: boolean;
}

export interface PricedCart extends Omit<CheckoutQuoteDto, "items"> {
  lines: PricedItem[];
}

type ProductLean = Pick<
  Product,
  | "slug"
  | "name"
  | "status"
  | "availability"
  | "priceCents"
  | "productionDays"
  | "options"
  | "variants"
  | "images"
> & { _id: unknown };

function priceItem(
  { slug, variantId, quantity }: CartItemInput,
  product: ProductLean | undefined,
): PricedItem {
  const published =
    product?.status === ProductStatus.PUBLISHED ? product : undefined;
  const variant = published?.variants.find(({ _id }) => _id.equals(variantId));
  const cover = published?.images[0];
  const reserved = product?.availability === ProductAvailability.IN_STOCK;
  const item: CheckoutItemDto = {
    slug,
    variantId,
    // Rascunho responde como produto que não existe, igual ao catálogo.
    name: published?.name ?? "",
    variantLabel:
      published?.options
        .flatMap(({ name }, index) => {
          const value = variant?.optionValues[index];
          return value === undefined ? [] : [`${name}: ${value}`];
        })
        .join(", ") ?? "",
    thumbUrl: cover ? mediaUrls(cover.fileId).thumb : null,
    quantity,
    unitPriceCents: 0,
    status: CartItemStatus.UNAVAILABLE,
    maxQuantity: null,
  };

  // Esgotado é indisponível, como no catálogo: não há quantidade a oferecer.
  if (published && variant?.active && (!reserved || variant.stock > 0)) {
    const enough = !reserved || variant.stock >= quantity;
    item.unitPriceCents = variant.priceCents ?? published.priceCents;
    item.status = enough ? CartItemStatus.OK : CartItemStatus.NOT_ENOUGH;
    item.maxQuantity = enough ? null : variant.stock;
  }
  return { item, productId: String(product?._id ?? ""), reserved };
}

function listDeliveryOptions(
  settings: DeliverySettingsDto,
  destination: DestinationInput | null,
  hasWhatsapp: boolean,
): DeliveryOptionDto[] {
  const { pickup, courier, courierArranged } = settings;
  const local =
    destination !== null &&
    destination.state === settings.state &&
    // "Mogi-Mirim" e "Mogi Mirim" são a mesma cidade.
    slugify(destination.city, "") === slugify(settings.city, "");
  const options: DeliveryOptionDto[] = [];

  if (pickup.enabled) {
    options.push({
      id: DeliveryMethod.PICKUP,
      method: DeliveryMethod.PICKUP,
      name: DELIVERY_METHOD_LABELS[DeliveryMethod.PICKUP],
      description: [pickup.address, pickup.instructions]
        .filter((part) => part !== "")
        .join(" · "),
      priceCents: 0,
      days: pickup.days,
    });
  }
  if (courier.enabled && local) {
    for (const tier of courier.tiers) {
      options.push({
        id: `${DeliveryMethod.COURIER}:${tier.id}`,
        method: DeliveryMethod.COURIER,
        name: tier.name,
        description: tier.description,
        priceCents: tier.priceCents,
        days: tier.days,
      });
    }
  }
  if (courierArranged.enabled && local && hasWhatsapp) {
    options.push({
      id: DeliveryMethod.COURIER_ARRANGED,
      method: DeliveryMethod.COURIER_ARRANGED,
      name: DELIVERY_METHOD_LABELS[DeliveryMethod.COURIER_ARRANGED],
      description: courierArranged.instructions,
      priceCents: null,
      days: null,
    });
  }
  return options;
}

/** Confere preço, estoque e entrega com os dados de agora. */
export async function priceCart({
  items,
  destination,
}: QuoteInput): Promise<PricedCart> {
  const [products, settings, store] = await Promise.all([
    ProductModel.find({ slug: { $in: items.map(({ slug }) => slug) } })
      .select(
        "slug name status availability priceCents productionDays options variants images",
      )
      .lean(),
    DeliverySettingsService.read(),
    StoreService.read(),
  ]);
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const lines = items.map((item) => priceItem(item, bySlug.get(item.slug)));
  const ok = lines.filter(({ item }) => item.status === CartItemStatus.OK);

  return {
    enabled:
      paymentConfig !== null &&
      (settings.pickup.enabled ||
        settings.courier.enabled ||
        (settings.courierArranged.enabled && store.whatsapp !== "")),
    lines,
    subtotalCents: ok.reduce(
      (total, { item }) => total + item.unitPriceCents * item.quantity,
      0,
    ),
    productionDays: Math.max(
      0,
      ...ok.map(({ item }) => bySlug.get(item.slug)?.productionDays ?? 0),
    ),
    deliveryOptions: listDeliveryOptions(
      settings,
      destination,
      store.whatsapp !== "",
    ),
  };
}

export async function quote(input: QuoteInput): Promise<CheckoutQuoteDto> {
  const { lines, ...cart } = await priceCart(input);
  return { ...cart, items: lines.map(({ item }) => item) };
}

export async function findAddress(
  postalCode: string,
  ip: string,
): Promise<PostalAddress> {
  countAddressSearch(ip);
  return lookupPostalCode(postalCode);
}

export * as CheckoutService from "./checkout.service.js";
