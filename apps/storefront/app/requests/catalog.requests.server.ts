import { apiGet } from "@/lib/api.server";
import type { CatalogPage, CatalogProduct, Testimonial } from "@/lib/types";

export async function listProducts(page: string): Promise<CatalogPage> {
  return apiGet<CatalogPage>(
    `/catalog/products?page=${encodeURIComponent(page)}`,
  );
}

export async function readProduct(slug: string): Promise<CatalogProduct> {
  return apiGet<CatalogProduct>(
    `/catalog/products/${encodeURIComponent(slug)}`,
  );
}

/** Já vem sorteado pela API, uma ordem a cada leitura. */
export async function listTestimonials(): Promise<Testimonial[]> {
  return apiGet<Testimonial[]>("/catalog/testimonials");
}

export * as CatalogRequests from "./catalog.requests.server";
