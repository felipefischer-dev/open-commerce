import {
  TESTIMONIAL_MAX_RATING,
  TESTIMONIAL_NAME_MAX_LENGTH,
  TESTIMONIAL_TEXT_MAX_LENGTH,
  type TestimonialSource,
} from "@open-commerce/shared";
import type { Testimonial } from "@/lib/types";
import type { SaveTestimonialPayload } from "@/requests/testimonials.requests";

/** O que está digitado, ainda sem conferir. */
export interface TestimonialFormState {
  name: string;
  text: string;
  /** null até a pessoa escolher. */
  source: TestimonialSource | null;
  /** undefined até a pessoa responder; null quando o cliente não deu nota. */
  rating: number | null | undefined;
}

export type TestimonialField = keyof TestimonialFormState | "consent";

export const RATINGS: readonly number[] = Array.from(
  { length: TESTIMONIAL_MAX_RATING },
  (_, index) => index + 1,
);

export function emptyTestimonial(): TestimonialFormState {
  return { name: "", text: "", source: null, rating: undefined };
}

export function fromTestimonial({
  name,
  text,
  source,
  rating,
}: Testimonial): TestimonialFormState {
  return { name, text, source, rating };
}

/** A autorização fica de fora: marcar a caixa sozinha não altera nada. */
export function isDirty(
  state: TestimonialFormState,
  saved: TestimonialFormState,
): boolean {
  return (
    state.name !== saved.name ||
    state.text !== saved.text ||
    state.source !== saved.source ||
    state.rating !== saved.rating
  );
}

/**
 * O que fazer com uma leitura mais nova do depoimento:
 * - `ignore`: os campos do formulário não mudaram na loja;
 * - `reset`: mostra a leitura, porque não há nada digitado para perder;
 * - `rebase`: mantém o que foi digitado e passa a comparar com a leitura.
 */
export function onNewerReading(
  state: TestimonialFormState,
  saved: TestimonialFormState,
  fresh: TestimonialFormState,
): "ignore" | "reset" | "rebase" {
  if (!isDirty(fresh, saved)) return "ignore";
  return isDirty(state, saved) ? "rebase" : "reset";
}

/** Na ordem da tela, para o foco ir ao primeiro erro. */
export function validateTestimonial(
  state: TestimonialFormState,
  consent: boolean,
): ReadonlyMap<TestimonialField, string> {
  const errors = new Map<TestimonialField, string>();
  const name = state.name.trim();
  if (name === "") {
    errors.set("name", "Informe o nome do cliente");
  } else if (name.length > TESTIMONIAL_NAME_MAX_LENGTH) {
    errors.set("name", `Use até ${TESTIMONIAL_NAME_MAX_LENGTH} caracteres`);
  }
  const text = state.text.trim();
  if (text === "") {
    errors.set("text", "Informe o texto do depoimento");
  } else if (text.length > TESTIMONIAL_TEXT_MAX_LENGTH) {
    errors.set("text", `Use até ${TESTIMONIAL_TEXT_MAX_LENGTH} caracteres`);
  }
  if (state.source === null) {
    errors.set("source", "Informe por onde o depoimento chegou");
  }
  if (state.rating === undefined) {
    errors.set(
      "rating",
      "Diga a nota que o cliente deu, ou marque que ele não deu",
    );
  }
  if (!consent) {
    errors.set(
      "consent",
      "Confirme que o cliente autorizou o uso do depoimento",
    );
  }
  return errors;
}

/** Null enquanto faltar alguma coisa. */
export function toPayload(
  state: TestimonialFormState,
  consent: boolean,
): SaveTestimonialPayload | null {
  const { source, rating } = state;
  if (validateTestimonial(state, consent).size > 0) return null;
  if (source === null || rating === undefined) return null;
  return {
    name: state.name.trim(),
    text: state.text.trim(),
    source,
    rating,
    consent: true,
  };
}

export function remainingText(text: string): string {
  const remaining = TESTIMONIAL_TEXT_MAX_LENGTH - text.trim().length;
  const count = Math.abs(remaining);
  const characters = count === 1 ? "1 caractere" : `${count} caracteres`;
  if (remaining < 0) return `Passou ${characters} do limite.`;
  return remaining === 1 ? `Resta ${characters}.` : `Restam ${characters}.`;
}
