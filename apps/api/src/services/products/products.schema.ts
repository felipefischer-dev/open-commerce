import {
  PRODUCT_MAX_OPTION_VALUES,
  PRODUCT_MAX_OPTIONS,
  PRODUCT_MAX_PRICE_CENTS,
  PRODUCT_MAX_PRODUCTION_DAYS,
  PRODUCT_MAX_SPECS,
  PRODUCT_MAX_STOCK,
  PRODUCT_MAX_VARIANTS,
  PRODUCT_SPEC_NAME_MAX_LENGTH,
  PRODUCT_SPEC_VALUE_MAX_LENGTH,
  PRODUCT_SUMMARY_MAX_LENGTH,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import { z } from "zod";
import { hasDuplicates, normalizeText, toOneLine } from "../../utils/text.js";
import {
  countCombinations,
  matchesCombinations,
} from "../../utils/variants.js";

const MAX_WEIGHT_GRAMS = 30_000;
const MAX_SIDE_CM = 200;

/** ObjectId do Mongo, em minúsculas como o banco devolve. */
export const objectId = z
  .string("ID inválido")
  .regex(/^[0-9a-f]{24}$/i, "ID inválido")
  .transform((value) => value.toLowerCase());

export function text(label: string, min: number, max: number) {
  const required = `Informe ${label}`;
  return z
    .string(required)
    .trim()
    .min(min, required)
    .max(max, `Use até ${max} caracteres em: ${label}`);
}

function lineOfText(label: string, min: number, max: number) {
  return text(label, min, max).overwrite(toOneLine);
}

function price(label: string) {
  const message = `Informe ${label} entre R$ 0,01 e R$ 100.000,00`;
  return z
    .number(message)
    .int(message)
    .min(1, message)
    .max(PRODUCT_MAX_PRICE_CENTS, message);
}

function side(label: string) {
  const message = `Informe ${label} da embalagem, até ${MAX_SIDE_CM} cm`;
  return z.number(message).positive(message).max(MAX_SIDE_CM, message);
}

const weightMessage =
  "Informe o peso da embalagem em gramas inteiros, até 30000";
const daysMessage = `Informe o prazo de produção entre 0 e ${PRODUCT_MAX_PRODUCTION_DAYS} dias`;
const stockMessage = `Informe o estoque da variação entre 0 e ${PRODUCT_MAX_STOCK}`;

const packageSchema = z.object(
  {
    weightGrams: z
      .number(weightMessage)
      .int(weightMessage)
      .positive(weightMessage)
      .max(MAX_WEIGHT_GRAMS, weightMessage),
    widthCm: side("a largura"),
    heightCm: side("a altura"),
    lengthCm: side("o comprimento"),
  },
  "Informe os dados da embalagem",
);

const optionSchema = z.object(
  {
    name: text("o nome da opção", 1, 30),
    values: z
      .array(text("o valor da opção", 1, 40), "Informe os valores da opção")
      .min(1, "Cada opção precisa ter pelo menos um valor")
      .max(
        PRODUCT_MAX_OPTION_VALUES,
        `Cada opção pode ter até ${PRODUCT_MAX_OPTION_VALUES} valores`,
      )
      .refine(
        (values) => !hasDuplicates(values.map(normalizeText)),
        "A opção tem valores repetidos",
      ),
  },
  "Opção inválida",
);

const specSchema = z.object(
  {
    name: lineOfText(
      "o nome da linha da ficha",
      1,
      PRODUCT_SPEC_NAME_MAX_LENGTH,
    ),
    value: lineOfText(
      "o valor da linha da ficha",
      1,
      PRODUCT_SPEC_VALUE_MAX_LENGTH,
    ),
  },
  "Linha da ficha inválida",
);

const variantSchema = z.object(
  {
    id: objectId.optional(),
    optionValues: z.array(
      z.string("Valor de variação inválido").trim(),
      "Informe os valores da variação",
    ),
    priceCents: price("o preço da variação").nullable(),
    stock: z
      .number(stockMessage)
      .int(stockMessage)
      .min(0, stockMessage)
      .max(PRODUCT_MAX_STOCK, stockMessage),
    active: z.boolean("Informe se a variação está ativa"),
  },
  "Variação inválida",
);

const productFieldsSchema = z.object(
  {
    name: text("o nome do produto", 1, 120),
    description: text("a descrição", 0, 5000),
    // `summary` e `specs` ausentes mantêm o que está salvo.
    summary: lineOfText("o resumo", 0, PRODUCT_SUMMARY_MAX_LENGTH).optional(),
    specs: z
      .array(specSchema, "Informe as linhas da ficha")
      .max(
        PRODUCT_MAX_SPECS,
        `A ficha pode ter até ${PRODUCT_MAX_SPECS} linhas`,
      )
      .refine(
        (specs) =>
          !hasDuplicates(specs.map((spec) => normalizeText(spec.name))),
        "A ficha tem linhas com o mesmo nome",
      )
      .optional(),
    status: z.enum(ProductStatus, "Situação do produto inválida"),
    availability: z.enum(ProductAvailability, "Forma de venda inválida"),
    priceCents: price("o preço do produto"),
    productionDays: z
      .number(daysMessage)
      .int(daysMessage)
      .min(0, daysMessage)
      .max(PRODUCT_MAX_PRODUCTION_DAYS, daysMessage),
    package: packageSchema.nullable(),
    options: z
      .array(optionSchema, "Informe as opções do produto")
      .max(
        PRODUCT_MAX_OPTIONS,
        `O produto pode ter até ${PRODUCT_MAX_OPTIONS} opções`,
      )
      .refine(
        (options) =>
          !hasDuplicates(options.map((option) => normalizeText(option.name))),
        "O produto tem opções com o mesmo nome",
      ),
    variants: z
      .array(variantSchema, "Informe as variações do produto")
      .refine(
        (variants) =>
          !hasDuplicates(variants.flatMap((variant) => variant.id ?? [])),
        "Há variações com o mesmo ID",
      ),
  },
  "Informe os dados do produto",
);

type ProductFields = z.infer<typeof productFieldsSchema>;

/** Regras que cruzam campos do mesmo produto. */
function checkProduct(
  product: ProductFields,
  context: z.RefinementCtx<ProductFields>,
): void {
  function fail(path: keyof ProductFields, message: string): void {
    context.addIssue({ code: "custom", path: [path], message });
  }

  if (
    product.availability === ProductAvailability.MADE_TO_ORDER &&
    product.productionDays < 1
  ) {
    fail(
      "productionDays",
      "Informe o prazo de produção: produto sob encomenda precisa de pelo menos 1 dia",
    );
  }

  // O total vem antes da lista: opções inválidas poderiam gerar milhões de combinações.
  if (countCombinations(product.options) > PRODUCT_MAX_VARIANTS) {
    fail(
      "variants",
      `O produto pode ter até ${PRODUCT_MAX_VARIANTS} variações`,
    );
  } else if (!matchesCombinations(product.options, product.variants)) {
    fail(
      "variants",
      "As variações precisam ter cada combinação das opções uma única vez",
    );
  }

  if (
    product.status === ProductStatus.PUBLISHED &&
    !product.variants.some((variant) => variant.active)
  ) {
    fail("variants", "Para publicar, deixe pelo menos uma variação ativa");
  }
}

export const saveProductSchema = productFieldsSchema.superRefine(checkProduct);

export type SaveProductInput = z.infer<typeof saveProductSchema>;

const revisionMessage = "Informe a revisão do produto";

/** `revision` é a que veio na leitura do produto. */
export const updateProductSchema = productFieldsSchema
  .extend({ revision: z.number(revisionMessage).int().min(0, revisionMessage) })
  .superRefine(checkProduct);

export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const productParamsSchema = z.object({ id: objectId });

export const productImageParamsSchema = z.object({
  id: objectId,
  imageId: objectId,
});

export const arrangeImagesSchema = z.object(
  {
    images: z.array(
      z.object(
        { id: objectId, alt: text("o texto alternativo da foto", 0, 160) },
        "Foto inválida",
      ),
      "Informe as fotos do produto",
    ),
  },
  "Informe as fotos do produto",
);

export type ArrangeImagesInput = z.infer<typeof arrangeImagesSchema>;
