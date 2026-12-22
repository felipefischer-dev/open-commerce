import type { Testimonials } from "@/lib/types";

/** O que quem visita a loja vê agora. */
export function sectionStatus({ enabled, items }: Testimonials): string {
  if (!enabled) return "A seção não aparece na loja.";
  return items.some(({ visible }) => visible)
    ? "A página inicial mostra até seis, sorteados a cada visita."
    : "Nada aparece ainda: cadastre ou mostre pelo menos um depoimento.";
}

export function ratingLabel(rating: number): string {
  return rating === 1 ? "1 estrela" : `${rating} estrelas`;
}
