import { TestimonialSource } from "@open-commerce/shared";

/** Como o depoimento chegou, dito para quem visita a loja. */
export const ARRIVAL_LABELS: Record<TestimonialSource, string> = {
  [TestimonialSource.WHATSAPP]: "Enviado pelo WhatsApp",
  [TestimonialSource.INSTAGRAM]: "Enviado pelo Instagram",
  [TestimonialSource.EMAIL]: "Enviado por e-mail",
  [TestimonialSource.IN_PERSON]: "Dito pessoalmente",
  [TestimonialSource.OTHER]: "Enviado à loja",
};
