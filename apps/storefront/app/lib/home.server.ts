import { CatalogRequests } from "@/requests/catalog.requests.server";
import { notFound } from "./api.server";
import type { CatalogPage, Testimonial } from "./types";

export interface HomeData extends CatalogPage {
  /** Vazio fora da primeira página. */
  testimonials: Testimonial[];
}

/** Os produtos valem mais: sem os depoimentos, a página abre sem a seção. */
async function testimonialsOrNone(): Promise<Testimonial[]> {
  try {
    return await CatalogRequests.listTestimonials();
  } catch (error) {
    console.error(
      "A página inicial abriu sem os depoimentos:",
      error instanceof Response ? `a API respondeu ${error.status}` : error,
    );
    return [];
  }
}

export async function loadHome(page: string): Promise<HomeData> {
  const [catalog, testimonials] = await Promise.all([
    CatalogRequests.listProducts(page),
    Number(page) === 1 ? testimonialsOrNone() : [],
  ]);
  if (catalog.page > catalog.pageCount) throw notFound();
  return { ...catalog, testimonials };
}
