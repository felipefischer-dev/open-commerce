/** Por onde o cliente mandou o depoimento. */
export enum TestimonialSource {
  WHATSAPP = "whatsapp",
  INSTAGRAM = "instagram",
  EMAIL = "email",
  IN_PERSON = "in_person",
  OTHER = "other",
}

export const TESTIMONIAL_SOURCE_LABELS: Record<TestimonialSource, string> = {
  [TestimonialSource.WHATSAPP]: "WhatsApp",
  [TestimonialSource.INSTAGRAM]: "Instagram",
  [TestimonialSource.EMAIL]: "E-mail",
  [TestimonialSource.IN_PERSON]: "Pessoalmente",
  [TestimonialSource.OTHER]: "Outro",
};

export const TESTIMONIAL_NAME_MAX_LENGTH = 60;
export const TESTIMONIAL_TEXT_MAX_LENGTH = 500;
export const TESTIMONIAL_MAX_RATING = 5;
