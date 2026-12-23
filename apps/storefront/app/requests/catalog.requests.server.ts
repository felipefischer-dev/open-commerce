import { apiGet, notFound } from "@/lib/api.server";
import type { CatalogPage, CatalogProduct } from "@/lib/types";

export async function listProducts(page: string): Promise<CatalogPage> {
  return apiGet<CatalogPage>(
    `/catalog/products?page=${encodeURIComponent(page)}`,
  );
}

/** Só produtos com foto: a página inicial é feita delas. */
export async function listWithPhoto(): Promise<CatalogPage> {
  return apiGet<CatalogPage>("/catalog/products?page=1&withPhoto=true");
}

export async function readProduct(slug: string): Promise<CatalogProduct> {
  // O fetch resolveria "." e ".." para outro endereço da API.
  if (slug === "." || slug === "..") throw notFound();
  return apiGet<CatalogProduct>(
    `/catalog/products/${encodeURIComponent(slug)}`,
  );
}

export * as CatalogRequests from "./catalog.requests.server";
