import assert from "node:assert/strict";
import { test } from "node:test";
import { TestimonialSource } from "@open-commerce/shared";
import { sectionStatus } from "@/lib/testimonials";
import type { Testimonial } from "@/lib/types";

function testimonial(visible: boolean): Testimonial {
  return {
    id: "1",
    name: "Nome",
    text: "Texto",
    rating: null,
    source: TestimonialSource.OTHER,
    visible,
    photo: null,
    consentedAt: "2026-01-01T00:00:00.000Z",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

test("desligada, a seção não aparece, mesmo com depoimentos", () => {
  assert.equal(
    sectionStatus({ enabled: false, items: [testimonial(true)] }),
    "A seção não aparece na loja.",
  );
});

test("ligada, basta um visível para aparecer", () => {
  assert.equal(
    sectionStatus({
      enabled: true,
      items: [testimonial(false), testimonial(true)],
    }),
    "A página inicial mostra até seis, sorteados a cada visita.",
  );
});

test("ligada sem nenhum visível, avisa que nada aparece", () => {
  const text =
    "Nada aparece ainda: cadastre ou mostre pelo menos um depoimento.";
  assert.equal(sectionStatus({ enabled: true, items: [] }), text);
  assert.equal(
    sectionStatus({ enabled: true, items: [testimonial(false)] }),
    text,
  );
});
