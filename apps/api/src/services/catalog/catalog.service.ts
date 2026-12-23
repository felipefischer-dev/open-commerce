import { ProductAvailability, ProductStatus } from "@open-commerce/shared";
import {
  type Product,
  ProductModel,
  type ProductVariant,
} from "../../models/product.model.js";
import { mediaUrls } from "../../utils/media.js";
import { activePriceRange } from "../../utils/variants.js";
import { productNotFound } from "../products/products.service.js";

const PAGE_SIZE = 24;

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
  availability: ProductAvailability;
  minPriceCents: number;
  maxPriceCents: number;
  soldOut: boolean;
  cover: CatalogImageDto | null;
}

export interface CatalogPageDto {
  items: CatalogItemDto[];
  page: number;
  pageCount: number;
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
  availability: ProductAvailability;
  productionDays: number;
  options: { name: string; values: string[] }[];
  variants: CatalogVariantDto[];
  images: CatalogImageDto[];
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
  "slug" | "name" | "availability" | "priceCents" | "variants" | "images"
>;

function toItem(row: ItemLean): CatalogItemDto {
  const [cover] = row.images;
  const available = row.variants.filter((variant) =>
    isAvailable(row.availability, variant),
  );
  return {
    slug: row.slug,
    name: row.name,
    availability: row.availability,
    // Um preço esgotado não pode ser o "a partir de" da vitrine.
    ...activePriceRange(
      available.length > 0 ? { ...row, variants: available } : row,
    ),
    soldOut: available.length === 0,
    cover: cover ? toImage(cover) : null,
  };
}

/** Produtos publicados, do mais novo para o mais antigo. */
export async function list(page: number): Promise<CatalogPageDto> {
  const published = { status: ProductStatus.PUBLISHED };
  const [rows, total] = await Promise.all([
    ProductModel.find(published)
      .select("slug name availability priceCents variants images")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    ProductModel.countDocuments(published),
  ]);
  return {
    items: rows.map(toItem),
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

export async function read(slug: string): Promise<CatalogProductDto> {
  // Rascunho responde como produto que não existe.
  const row = await ProductModel.findOne({
    slug,
    status: ProductStatus.PUBLISHED,
  }).lean();
  if (!row) throw productNotFound();
  return {
    slug: row.slug,
    name: row.name,
    description: row.description,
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
  };
}

export * as CatalogService from "./catalog.service.js";
