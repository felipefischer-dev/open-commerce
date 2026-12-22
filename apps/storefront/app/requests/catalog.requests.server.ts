import { apiGet, notFound } from "@/lib/api.server";
import type { CatalogPage, CatalogProduct } from "@/lib/types";

export async function listProducts(page: string): Promise<CatalogPage> {
  return apiGet<CatalogPage>(
    `/catalog/products?page=${encodeURIComponent(page)}`,
  );
}

export async function readProduct(slug: string): Promise<CatalogProduct> {
  // O fetch resolveria "." e ".." para outro endereço da API.
  if (slug === "." || slug === "..") throw notFound();
  return apiGet<CatalogProduct>(
    `/catalog/products/${encodeURIComponent(slug)}`,
  );
}

export * as CatalogRequests from "./catalog.requests.server";
