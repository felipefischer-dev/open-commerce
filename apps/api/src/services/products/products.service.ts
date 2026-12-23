import { ProductAvailability, type ProductStatus } from "@open-commerce/shared";
import { Types } from "mongoose";
import { discardObjects } from "../../infra/storage.js";
import {
  type Product,
  ProductModel,
  type ProductVariant,
} from "../../models/product.model.js";
import { httpError, isDuplicateKey } from "../../utils/errors.js";
import { mediaKeys, mediaUrls } from "../../utils/media.js";
import { slugify } from "../../utils/text.js";
import { activePriceRange, combinationKey } from "../../utils/variants.js";
import type {
  SaveProductInput,
  UpdateProductInput,
} from "./products.schema.js";

export interface ProductImageDto {
  id: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  alt: string;
}

export interface ProductOptionDto {
  name: string;
  values: string[];
}

export interface ProductSpecDto {
  name: string;
  value: string;
}

export interface ProductVariantDto {
  id: string;
  /** Um valor por opção, na ordem de `options`. Vazio em produto sem opções. */
  optionValues: string[];
  /** null usa o preço do produto. */
  priceCents: number | null;
  stock: number;
  active: boolean;
}

export interface PackageDto {
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
}

export interface ProductDto {
  id: string;
  slug: string;
  name: string;
  description: string;
  summary: string;
  specs: ProductSpecDto[];
  status: ProductStatus;
  availability: ProductAvailability;
  priceCents: number;
  productionDays: number;
  package: PackageDto | null;
  options: ProductOptionDto[];
  variants: ProductVariantDto[];
  images: ProductImageDto[];
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductSummaryDto {
  id: string;
  name: string;
  status: ProductStatus;
  availability: ProductAvailability;
  /** Menor e maior preço entre as variações ativas (ou o preço do produto, se nenhuma). */
  minPriceCents: number;
  maxPriceCents: number;
  /** Soma do estoque das variações ativas; null em produto sob encomenda. */
  totalStock: number | null;
  activeVariantCount: number;
  thumbUrl: string | null;
  /** Tamanho da foto original da capa: decide se ela pode abrir a loja. */
  coverSize: { width: number; height: number } | null;
  updatedAt: string;
}

/** Produtos salvos antes destes campos não os têm, e o `.lean()` não os completa. */
export type LateProductFields = Partial<Pick<Product, "summary" | "specs">>;

type ProductLean = Omit<Product, "id" | "_id" | keyof LateProductFields> &
  LateProductFields & { _id: unknown };

export function toSpecs(specs: LateProductFields["specs"]): ProductSpecDto[] {
  return (specs ?? []).map(({ name, value }) => ({ name, value }));
}

export function toProduct(row: ProductLean): ProductDto {
  return {
    id: String(row._id),
    slug: row.slug,
    name: row.name,
    description: row.description,
    summary: row.summary ?? "",
    specs: toSpecs(row.specs),
    status: row.status,
    availability: row.availability,
    priceCents: row.priceCents,
    productionDays: row.productionDays,
    package: row.package
      ? {
          weightGrams: row.package.weightGrams,
          widthCm: row.package.widthCm,
          heightCm: row.package.heightCm,
          lengthCm: row.package.lengthCm,
        }
      : null,
    options: row.options.map(({ name, values }) => ({
      name,
      values: [...values],
    })),
    variants: row.variants.map((variant) => ({
      id: String(variant._id),
      optionValues: [...variant.optionValues],
      priceCents: variant.priceCents,
      stock: variant.stock,
      active: variant.active,
    })),
    images: row.images.map((image) => {
      const urls = mediaUrls(image.fileId);
      return {
        id: String(image._id),
        url: urls.large,
        thumbUrl: urls.thumb,
        width: image.width,
        height: image.height,
        alt: image.alt,
      };
    }),
    revision: row.revision,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type SummaryLean = Pick<
  ProductLean,
  | "_id"
  | "name"
  | "status"
  | "availability"
  | "priceCents"
  | "variants"
  | "images"
  | "updatedAt"
>;

function toSummary(row: SummaryLean): ProductSummaryDto {
  const active = row.variants.filter((variant) => variant.active);
  const [cover] = row.images;
  return {
    id: String(row._id),
    name: row.name,
    status: row.status,
    availability: row.availability,
    ...activePriceRange(row),
    totalStock:
      row.availability === ProductAvailability.MADE_TO_ORDER
        ? null
        : active.reduce((total, variant) => total + variant.stock, 0),
    activeVariantCount: active.length,
    thumbUrl: cover ? mediaUrls(cover.fileId).thumb : null,
    coverSize: cover ? { width: cover.width, height: cover.height } : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function productNotFound() {
  return httpError(404, "Produto não encontrado");
}

/**
 * Mantém o `_id` das variações que continuam: pelo `id` enviado ou, sem ele,
 * pela combinação, desde que nenhuma outra variação do corpo use aquele `_id`.
 */
function resolveVariants(
  existing: ProductVariant[],
  input: SaveProductInput["variants"],
): ProductVariant[] {
  const byId = new Map(
    existing.map((variant) => [String(variant._id), variant._id]),
  );
  const claimed = new Set(input.flatMap((variant) => variant.id ?? []));
  const byCombination = new Map(
    existing.flatMap((variant) =>
      claimed.has(String(variant._id))
        ? []
        : [[combinationKey(variant.optionValues), variant._id] as const],
    ),
  );

  return input.map(({ id, ...fields }) => {
    if (id === undefined) {
      const kept = byCombination.get(combinationKey(fields.optionValues));
      return { ...fields, _id: kept ?? new Types.ObjectId() };
    }
    const kept = byId.get(id);
    if (!kept) {
      throw httpError(400, "Uma das variações não pertence a este produto");
    }
    return { ...fields, _id: kept };
  });
}

export async function list(): Promise<ProductSummaryDto[]> {
  const rows = await ProductModel.find()
    .select("-description -specs")
    .sort({ updatedAt: -1, _id: -1 })
    .lean();
  return rows.map(toSummary);
}

export async function read(id: string): Promise<ProductDto> {
  const row = await ProductModel.findById(id).lean();
  if (!row) throw productNotFound();
  return toProduct(row);
}

export async function create(input: SaveProductInput): Promise<ProductDto> {
  // A corrida entre slugs iguais só se resolve com o índice único já criado.
  await ProductModel.init();

  const base = slugify(input.name, "produto");
  const variants = resolveVariants([], input.variants);
  const rows = await ProductModel.find({
    slug: new RegExp(`^${base}(-\\d+)?$`),
  })
    .select("slug")
    .lean();
  const taken = new Set(rows.map((row) => row.slug));

  for (let suffix = 1; ; suffix += 1) {
    const slug = suffix === 1 ? base : `${base}-${suffix}`;
    if (taken.has(slug)) continue;
    try {
      return toProduct(await ProductModel.create({ ...input, variants, slug }));
    } catch (error) {
      if (!isDuplicateKey(error, "slug")) throw error;
    }
  }
}

function staleProduct() {
  return httpError(
    409,
    "Este produto mudou depois que você abriu a página. Recarregue para ver a versão atual.",
  );
}

export async function update(
  id: string,
  { revision, ...input }: UpdateProductInput,
): Promise<ProductDto> {
  const current = await ProductModel.findById(id)
    .select("revision variants")
    .lean();
  if (!current) throw productNotFound();
  if (current.revision !== revision) throw staleProduct();

  const variants = resolveVariants(current.variants, input.variants);
  const updated = await ProductModel.findOneAndUpdate(
    { _id: id, revision },
    { $set: { ...input, variants }, $inc: { revision: 1 } },
    { returnDocument: "after" },
  ).lean();
  if (updated) return toProduct(updated);

  throw (await ProductModel.exists({ _id: id }))
    ? staleProduct()
    : productNotFound();
}

export async function remove(id: string): Promise<void> {
  const removed = await ProductModel.findOneAndDelete({ _id: id }).lean();
  if (!removed) throw productNotFound();
  await discardObjects(
    removed.images.flatMap((image) => Object.values(mediaKeys(image.fileId))),
  );
}

export * as ProductsService from "./products.service.js";
