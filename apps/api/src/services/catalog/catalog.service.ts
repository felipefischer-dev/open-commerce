import { ProductAvailability, ProductStatus } from "@open-commerce/shared";
import type { QueryFilter } from "mongoose";
import {
  type Product,
  ProductModel,
  type ProductVariant,
} from "../../models/product.model.js";
import { mediaUrls } from "../../utils/media.js";
import { activePriceRange } from "../../utils/variants.js";
import {
  type LateProductFields,
  type ProductSpecDto,
  productNotFound,
  toSpecs,
} from "../products/products.service.js";
import type { ListCatalogInput } from "./catalog.schema.js";

const PAGE_SIZE = 24;
const MAX_ITEM_SPECS = 4;
const MAX_RELATED = 4;

export interface CatalogImageDto {
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  alt: string;
}

export interface CatalogItemDto {
  slug: string;
  name: string;
  summary: string;
  /** Só as primeiras linhas da ficha. */
  specs: ProductSpecDto[];
  availability: ProductAvailability;
  productionDays: number;
  minPriceCents: number;
  maxPriceCents: number;
  soldOut: boolean;
  cover: CatalogImageDto | null;
}

export interface CatalogPageDto {
  items: CatalogItemDto[];
  page: number;
  pageCount: number;
  /** Produtos do filtro pedido, em todas as páginas. */
  total: number;
}

export interface CatalogVariantDto {
  id: string;
  optionValues: string[];
  priceCents: number;
  /** A quantidade em estoque não sai da API. */
  available: boolean;
}

export interface CatalogProductDto {
  slug: string;
  name: string;
  description: string;
  summary: string;
  specs: ProductSpecDto[];
  availability: ProductAvailability;
  productionDays: number;
  options: { name: string; values: string[] }[];
  variants: CatalogVariantDto[];
  images: CatalogImageDto[];
  /** Outros produtos publicados com foto, do mais novo ao mais antigo. */
  related: CatalogItemDto[];
}

function toImage(image: Product["images"][number]): CatalogImageDto {
  const urls = mediaUrls(image.fileId);
  return {
    url: urls.large,
    thumbUrl: urls.thumb,
    width: image.width,
    height: image.height,
    alt: image.alt,
  };
}

function isAvailable(
  availability: ProductAvailability,
  variant: ProductVariant,
): boolean {
  if (!variant.active) return false;
  return (
    availability === ProductAvailability.MADE_TO_ORDER || variant.stock > 0
  );
}

type ItemLean = Pick<
  Product,
  | "slug"
  | "name"
  | "availability"
  | "productionDays"
  | "priceCents"
  | "variants"
  | "images"
> &
  LateProductFields;

function toItem(row: ItemLean): CatalogItemDto {
  const [cover] = row.images;
  const available = row.variants.filter((variant) =>
    isAvailable(row.availability, variant),
  );
  return {
    slug: row.slug,
    name: row.name,
    summary: row.summary ?? "",
    specs: toSpecs(row.specs).slice(0, MAX_ITEM_SPECS),
    availability: row.availability,
    productionDays: row.productionDays,
    // Um preço esgotado não pode ser o "a partir de" da vitrine.
    ...activePriceRange(
      available.length > 0 ? { ...row, variants: available } : row,
    ),
    soldOut: available.length === 0,
    cover: cover ? toImage(cover) : null,
  };
}

const PUBLISHED = { status: ProductStatus.PUBLISHED };
const WITH_PHOTO = { "images.0": { $exists: true } };

/** Do mais novo para o mais antigo. */
function findItems(filter: QueryFilter<Product>) {
  return ProductModel.find(filter)
    .select(
      "slug name summary specs availability productionDays priceCents variants images",
    )
    .sort({ createdAt: -1, _id: -1 });
}

export async function list({
  page,
  withPhoto,
}: ListCatalogInput): Promise<CatalogPageDto> {
  const filter = withPhoto ? { ...PUBLISHED, ...WITH_PHOTO } : PUBLISHED;
  const [rows, total] = await Promise.all([
    findItems(filter)
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);
  return {
    items: rows.map(toItem),
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    total,
  };
}

export async function read(slug: string): Promise<CatalogProductDto> {
  const [row, related] = await Promise.all([
    // Rascunho responde como produto que não existe.
    ProductModel.findOne({ ...PUBLISHED, slug }).lean(),
    findItems({ ...PUBLISHED, ...WITH_PHOTO, slug: { $ne: slug } })
      .limit(MAX_RELATED)
      .lean(),
  ]);
  if (!row) throw productNotFound();
  return {
    slug: row.slug,
    name: row.name,
    description: row.description,
    summary: row.summary ?? "",
    specs: toSpecs(row.specs),
    availability: row.availability,
    productionDays: row.productionDays,
    options: row.options.map(({ name, values }) => ({
      name,
      values: [...values],
    })),
    variants: row.variants.map((variant) => ({
      id: String(variant._id),
      optionValues: [...variant.optionValues],
      priceCents: variant.priceCents ?? row.priceCents,
      available: isAvailable(row.availability, variant),
    })),
    images: row.images.map(toImage),
    related: related.map(toItem),
  };
}

export * as CatalogService from "./catalog.service.js";
