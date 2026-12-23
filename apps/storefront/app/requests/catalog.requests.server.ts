import { apiGet, notFound } from "@/lib/api.server";
import type { CatalogPage, CatalogProduct, Testimonial } from "@/lib/types";

/** A seção é opcional: não pode segurar a página inicial. */
const TESTIMONIALS_TIMEOUT_MS = 2_000;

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

/** Já vem sorteado pela API, uma ordem a cada leitura. */
export async function listTestimonials(): Promise<Testimonial[]> {
  return apiGet<Testimonial[]>(
    "/catalog/testimonials",
    TESTIMONIALS_TIMEOUT_MS,
  );
}

export * as CatalogRequests from "./catalog.requests.server";
