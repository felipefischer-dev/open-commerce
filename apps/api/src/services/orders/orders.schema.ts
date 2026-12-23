import { OrderStatus } from "@open-commerce/shared";
import { z } from "zod";
import { objectId, text } from "../products/products.schema.js";

const statusMessage = "Situação do pedido inválida";
const pageMessage = "Página inválida";

/** `?status=` sem valor é o mesmo que não filtrar. */
function blankAsMissing(value: unknown): unknown {
  return value === "" ? undefined : value;
}

export const listOrdersSchema = z.object({
  status: z.preprocess(
    blankAsMissing,
    z.enum(OrderStatus, statusMessage).optional(),
  ),
  q: z
    .string("Busca inválida")
    .trim()
    .max(120, "Busca inválida")
    // O banco recusa a expressão com um caractere nulo.
    .refine((value) => !/\p{Cc}/u.test(value), "Busca inválida")
    .default(""),
  page: z.preprocess(
    blankAsMissing,
    z.coerce
      .number(pageMessage)
      .int(pageMessage)
      .min(1, pageMessage)
      .max(10_000, pageMessage)
      .default(1),
  ),
});

export type ListOrdersInput = z.infer<typeof listOrdersSchema>;

export const orderParamsSchema = z.object({ id: objectId });

export const advanceOrderSchema = z.object(
  {
    /** A situação que a tela mostrava. */
    from: z.enum(OrderStatus, statusMessage),
    to: z.enum(OrderStatus, statusMessage),
    trackingCode: text("o código de rastreio", 0, 60).optional(),
  },
  "Informe a nova situação do pedido",
);

export type AdvanceOrderInput = z.infer<typeof advanceOrderSchema>;
