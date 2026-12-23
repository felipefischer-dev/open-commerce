import { apiFetch } from "@/lib/api";
import type { Product, ProductSummary, ProductVariant } from "@/lib/types";

export type SaveVariantPayload = Omit<ProductVariant, "id"> & { id?: string };

export interface CreateProductPayload
  extends Pick<
    Product,
    | "name"
    | "description"
    | "summary"
    | "specs"
    | "status"
    | "availability"
    | "priceCents"
    | "productionDays"
    | "package"
    | "options"
  > {
  variants: SaveVariantPayload[];
}

export interface UpdateProductPayload extends CreateProductPayload {
  /** A que veio na leitura do produto. */
  revision: number;
}

export interface ArrangedImage {
  id: string;
  alt: string;
}

export async function listProducts(): Promise<ProductSummary[]> {
  return apiFetch<ProductSummary[]>("/products");
}

export async function readProduct(id: string): Promise<Product> {
  return apiFetch<Product>(`/products/${encodeURIComponent(id)}`);
}

export async function createProduct(
  payload: CreateProductPayload,
): Promise<Product> {
  return apiFetch<Product>("/products", { method: "POST", body: payload });
}

export async function updateProduct(
  id: string,
  payload: UpdateProductPayload,
): Promise<Product> {
  return apiFetch<Product>(`/products/${id}`, { method: "PUT", body: payload });
}

export async function deleteProduct(id: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/products/${id}`, { method: "DELETE" });
}

export async function addImage(id: string, file: File): Promise<Product> {
  const body = new FormData();
  body.set("file", file);
  return apiFetch<Product>(`/products/${id}/images`, { method: "POST", body });
}

export async function arrangeImages(
  id: string,
  images: ArrangedImage[],
): Promise<Product> {
  return apiFetch<Product>(`/products/${id}/images`, {
    method: "PUT",
    body: { images },
  });
}

export async function removeImage(
  id: string,
  imageId: string,
): Promise<Product> {
  return apiFetch<Product>(`/products/${id}/images/${imageId}`, {
    method: "DELETE",
  });
}

export * as ProductsRequests from "./products.requests";
