import { z } from "zod";

export const listCatalogSchema = z.object({
  page: z.coerce
    .number("Página inválida")
    .int("Página inválida")
    .min(1, "Página inválida")
    .max(10_000, "Página inválida")
    .default(1),
});

export const catalogProductParamsSchema = z.object({
  slug: z.string().min(1).max(200),
});
