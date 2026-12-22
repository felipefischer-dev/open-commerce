import assert from "node:assert/strict";
import { test } from "node:test";
import { TestimonialSource } from "@open-commerce/shared";
import {
  emptyTestimonial,
  fromTestimonial,
  isDirty,
  onNewerReading,
  remainingText,
  type TestimonialFormState,
  toPayload,
  validateTestimonial,
} from "@/lib/testimonial-form";
import type { Testimonial } from "@/lib/types";

const valid: TestimonialFormState = {
  name: "Nome",
  text: "Texto",
  source: TestimonialSource.EMAIL,
  rating: 3,
};

const testimonial: Testimonial = {
  id: "1",
  name: "Nome",
  text: "Texto",
  source: TestimonialSource.EMAIL,
  rating: 3,
  visible: true,
  photo: null,
  consentedAt: "2026-01-02T12:00:00.000Z",
  createdAt: "2026-01-01T12:00:00.000Z",
};

function errorsOf(changes: Partial<TestimonialFormState>, consent = true) {
  return [...validateTestimonial({ ...valid, ...changes }, consent).keys()];
}

test("cadastro vazio aponta tudo o que falta, na ordem da tela", () => {
  assert.deepEqual(
    [...validateTestimonial(emptyTestimonial(), false).keys()],
    ["name", "text", "source", "rating", "consent"],
  );
  assert.equal(toPayload(emptyTestimonial(), false), null);
});

test("nada vem escolhido no cadastro", () => {
  const { source, rating } = emptyTestimonial();
  assert.equal(source, null);
  assert.equal(rating, undefined);
});

test("nome e texto só com espaços não valem", () => {
  assert.deepEqual(errorsOf({ name: "  " }), ["name"]);
  assert.deepEqual(errorsOf({ text: " \n " }), ["text"]);
});

test("os limites contam sem os espaços das pontas", () => {
  assert.deepEqual(errorsOf({ name: ` ${"a".repeat(60)} ` }), []);
  assert.deepEqual(errorsOf({ name: "a".repeat(61) }), ["name"]);
  assert.deepEqual(errorsOf({ text: ` ${"a".repeat(500)} ` }), []);
  assert.deepEqual(errorsOf({ text: "a".repeat(501) }), ["text"]);
});

test("por onde chegou é obrigatório", () => {
  assert.deepEqual(errorsOf({ source: null }), ["source"]);
});

test("nota sem resposta é erro; cliente que não deu nota não é", () => {
  const missing = validateTestimonial({ ...valid, rating: undefined }, true);
  assert.equal(
    missing.get("rating"),
    "Diga a nota que o cliente deu, ou marque que ele não deu",
  );
  assert.deepEqual(errorsOf({ rating: null }), []);
  assert.equal(toPayload({ ...valid, rating: undefined }, true), null);
  assert.equal(toPayload({ ...valid, rating: null }, true)?.rating, null);
});

test("sem a autorização confirmada, não salva", () => {
  assert.deepEqual(errorsOf({}, false), ["consent"]);
  assert.equal(toPayload(valid, false), null);
});

test("o envio leva os textos sem espaços nas pontas e a autorização", () => {
  assert.deepEqual(
    toPayload({ ...valid, name: " Nome ", text: "\nUm\n\nDois " }, true),
    {
      name: "Nome",
      text: "Um\n\nDois",
      source: TestimonialSource.EMAIL,
      rating: 3,
      consent: true,
    },
  );
});

test("qualquer campo mudado conta como alteração, e desfazer zera", () => {
  assert.equal(isDirty({ ...valid }, valid), false);
  assert.equal(isDirty({ ...valid, name: "Outro" }, valid), true);
  assert.equal(isDirty({ ...valid, text: "Outro" }, valid), true);
  assert.equal(
    isDirty({ ...valid, source: TestimonialSource.OTHER }, valid),
    true,
  );
  assert.equal(isDirty({ ...valid, rating: null }, valid), true);
  assert.equal(
    isDirty({ ...emptyTestimonial(), rating: null }, emptyTestimonial()),
    true,
  );
});

test("a edição parte dos quatro campos salvos, sem inventar nota", () => {
  assert.deepEqual(fromTestimonial({ ...testimonial, rating: null }), {
    name: "Nome",
    text: "Texto",
    source: TestimonialSource.EMAIL,
    rating: null,
  });
});

test("leitura nova entra no formulário sem alterações", () => {
  const fresh = { ...valid, text: "Outro" };
  assert.equal(onNewerReading(valid, valid, fresh), "reset");
});

test("leitura nova não apaga o digitado e vira a base da comparação", () => {
  const typed = { ...valid, text: "Digitado" };
  const fresh = { ...valid, text: "Outro" };
  assert.equal(onNewerReading(typed, valid, fresh), "rebase");
  assert.equal(isDirty(typed, fresh), true);
});

test("salvamento com a resposta perdida deixa de contar como alteração", () => {
  const typed = { ...valid, text: "B" };
  const fresh = { ...typed };
  assert.equal(onNewerReading(typed, valid, fresh), "rebase");
  assert.equal(isDirty(typed, fresh), false);
  // Voltar ao texto antigo agora é uma alteração de verdade.
  assert.equal(isDirty(valid, fresh), true);
});

test("mudança só na foto ou na visibilidade não mexe no formulário", () => {
  const fresh = fromTestimonial({
    ...testimonial,
    visible: false,
    photo: { url: "/foto", thumbUrl: "/mini", width: 800, height: 600 },
  });
  const typed = { ...valid, text: "Digitado" };
  assert.equal(onNewerReading(valid, valid, fresh), "ignore");
  assert.equal(onNewerReading(typed, valid, fresh), "ignore");
});

test("a contagem diz quanto resta ou quanto passou", () => {
  assert.equal(remainingText(""), "Restam 500 caracteres.");
  assert.equal(remainingText("a".repeat(499)), "Resta 1 caractere.");
  assert.equal(remainingText("a".repeat(500)), "Restam 0 caracteres.");
  assert.equal(
    remainingText(`  ${"a".repeat(500)}\n `),
    "Restam 0 caracteres.",
  );
  assert.equal(
    remainingText("a".repeat(502)),
    "Passou 2 caracteres do limite.",
  );
});
