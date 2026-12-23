import {
  TESTIMONIAL_MAX_RATING,
  TESTIMONIAL_NAME_MAX_LENGTH,
  TESTIMONIAL_TEXT_MAX_LENGTH,
  TestimonialSource,
} from "@open-commerce/shared";
import { z } from "zod";
import { lineOfText, objectId, text } from "../../utils/schema.js";

const ratingMessage = `Informe a nota de 1 a ${TESTIMONIAL_MAX_RATING}, ou deixe sem nota`;

export const saveTestimonialSchema = z.object(
  {
    name: lineOfText("o nome do cliente", 1, TESTIMONIAL_NAME_MAX_LENGTH),
    text: text("o texto do depoimento", 1, TESTIMONIAL_TEXT_MAX_LENGTH),
    /** Obrigatória mesmo sem nota: a API não supõe uma no lugar do cliente. */
    rating: z
      .number(ratingMessage)
      .int(ratingMessage)
      .min(1, ratingMessage)
      .max(TESTIMONIAL_MAX_RATING, ratingMessage)
      .nullable(),
    source: z.enum(TestimonialSource, "Informe por onde o depoimento chegou"),
    consent: z.literal(
      true,
      "Confirme que o cliente autorizou o uso do depoimento",
    ),
  },
  "Informe os dados do depoimento",
);

export type SaveTestimonialInput = z.infer<typeof saveTestimonialSchema>;

export const testimonialParamsSchema = z.object({ id: objectId });

export const testimonialVisibilitySchema = z.object(
  { visible: z.boolean("Informe se o depoimento aparece na loja") },
  "Informe se o depoimento aparece na loja",
);

export type TestimonialVisibilityInput = z.infer<
  typeof testimonialVisibilitySchema
>;

export const testimonialSettingsSchema = z.object(
  { enabled: z.boolean("Informe se a seção de depoimentos está ligada") },
  "Informe se a seção de depoimentos está ligada",
);

export type TestimonialSettingsInput = z.infer<
  typeof testimonialSettingsSchema
>;
