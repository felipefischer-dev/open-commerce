import { z } from "zod";

export const listCatalogSchema = z.object({
  page: z.coerce
    .number("Página inválida")
    .int("Página inválida")
    .min(1, "Página inválida")
    .max(10_000, "Página inválida")
    .default(1),
  withPhoto: z
    .stringbool({
      truthy: ["true"],
      falsy: ["false"],
      case: "sensitive",
      error: "O filtro de foto aceita só true ou false",
    })
    .default(false),
});

export type ListCatalogInput = z.infer<typeof listCatalogSchema>;

export const catalogProductParamsSchema = z.object({
  slug: z.string().min(1).max(200),
});
