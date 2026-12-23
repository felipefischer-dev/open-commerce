import {
  CartItemStatus,
  DELIVERY_METHOD_LABELS,
  DeliveryMethod,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import { freightConfig, paymentConfig } from "../../infra/env.js";
import { createIpThrottle } from "../../internal/ip-throttle.js";
import {
  createPostalCodeLookup,
  type PostalAddress,
} from "../../internal/postal-code.js";
import {
  type Product,
  ProductModel,
  type ProductPackage,
} from "../../models/product.model.js";
import { HttpError, httpError } from "../../utils/errors.js";
import { mediaUrls } from "../../utils/media.js";
import { slugify } from "../../utils/text.js";
import {
  type DeliverySettingsDto,
  DeliverySettingsService,
} from "../delivery-settings/delivery-settings.service.js";
import { StoreService } from "../store/store.service.js";
import { quoteCarriers } from "./carrier-quotes.js";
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
  /** "pickup", "courier_arranged", "courier:<tierId>", "carrier:<serviceId>". */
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
  /** A transportadora atenderia, mas o cálculo do frete falhou. */
  carrierFailed: boolean;
}

/** Item conferido, com o que o pedido grava e a resposta pública não mostra. */
export interface PricedItem {
  item: CheckoutItemDto;
  productId: string;
  reserved: boolean;
  /** null: sem as medidas, a transportadora não calcula. */
  package: ProductPackage | null;
}

export interface PricedCart
  extends Omit<CheckoutQuoteDto, "items" | "carrierFailed"> {
  lines: PricedItem[];
  /** Por que o cálculo do frete falhou, quando falhou. */
  carrierError: HttpError | null;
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
  | "package"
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
  return {
    item,
    productId: String(product?._id ?? ""),
    reserved,
    package: product?.package ?? null,
  };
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

/** Uma falha aqui não derruba o resto do orçamento. */
async function listCarrierOptions(
  { carrier }: DeliverySettingsDto,
  destination: DestinationInput | null,
  lines: readonly PricedItem[],
  ip: string,
): Promise<{ options: DeliveryOptionDto[]; error: HttpError | null }> {
  const none = { options: [], error: null };
  if (freightConfig === null || !carrier.enabled || !destination) return none;
  const items = lines.flatMap(({ item, package: box }) =>
    box === null
      ? []
      : [
          {
            id: item.variantId,
            quantity: item.quantity,
            unitPriceCents: item.unitPriceCents,
            weightGrams: box.weightGrams,
            widthCm: box.widthCm,
            heightCm: box.heightCm,
            lengthCm: box.lengthCm,
          },
        ],
  );
  // Calcular só parte dos itens daria um frete menor que o de verdade.
  if (items.length === 0 || items.length < lines.length) return none;

  try {
    const quotes = await quoteCarriers(
      {
        fromPostalCode: carrier.originPostalCode,
        toPostalCode: destination.postalCode,
        items,
      },
      ip,
    );
    const options = quotes.map((quote) => ({
      id: `${DeliveryMethod.CARRIER}:${quote.serviceId}`,
      method: DeliveryMethod.CARRIER,
      name: `${quote.company} ${quote.name}`,
      description: "",
      priceCents: quote.priceCents,
      days: quote.days,
    }));
    return { options, error: null };
  } catch (error) {
    return {
      options: [],
      // O motivo, que fala com a loja, já foi para o log. O limite por endereço
      // é o único recado para quem compra.
      error:
        error instanceof HttpError && error.statusCode === 429
          ? error
          : httpError(
              502,
              "Não deu para calcular o frete agora. Tente de novo ou escolha outra entrega.",
            ),
    };
  }
}

/**
 * Confere preço, estoque e entrega com os dados de agora. `withCarrier` falso
 * poupa o cálculo do frete de quem já escolheu outra entrega.
 */
export async function priceCart(
  { items, destination }: QuoteInput,
  { ip, withCarrier }: { ip: string; withCarrier: boolean },
): Promise<PricedCart> {
  const [products, settings, store] = await Promise.all([
    ProductModel.find({ slug: { $in: items.map(({ slug }) => slug) } })
      .select(
        "slug name status availability priceCents productionDays options variants images package",
      )
      .lean(),
    DeliverySettingsService.read(),
    StoreService.read(),
  ]);
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const lines = items.map((item) => priceItem(item, bySlug.get(item.slug)));
  const ok = lines.filter(({ item }) => item.status === CartItemStatus.OK);
  const carrier = await listCarrierOptions(
    settings,
    withCarrier ? destination : null,
    ok,
    ip,
  );

  return {
    enabled:
      paymentConfig !== null &&
      (settings.pickup.enabled ||
        settings.courier.enabled ||
        (settings.carrier.enabled && freightConfig !== null) ||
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
    deliveryOptions: [
      ...listDeliveryOptions(settings, destination, store.whatsapp !== ""),
      ...carrier.options,
    ],
    carrierError: carrier.error,
  };
}

export async function quote(
  input: QuoteInput,
  ip: string,
): Promise<CheckoutQuoteDto> {
  const { lines, carrierError, ...cart } = await priceCart(input, {
    ip,
    withCarrier: true,
  });
  return {
    ...cart,
    items: lines.map(({ item }) => item),
    carrierFailed: carrierError !== null,
  };
}

export async function findAddress(
  postalCode: string,
  ip: string,
): Promise<PostalAddress> {
  countAddressSearch(ip);
  return lookupPostalCode(postalCode);
}

export * as CheckoutService from "./checkout.service.js";
