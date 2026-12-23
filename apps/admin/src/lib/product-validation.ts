import {
  formatCents,
  PRODUCT_MAX_PRICE_CENTS,
  PRODUCT_MAX_PRODUCTION_DAYS,
  PRODUCT_MAX_STOCK,
  PRODUCT_MAX_VARIANTS,
  PRODUCT_SPEC_NAME_MAX_LENGTH,
  PRODUCT_SPEC_VALUE_MAX_LENGTH,
  PRODUCT_SUMMARY_MAX_LENGTH,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import { parseInteger, parseMeasure, parsePrice } from "@/lib/numbers";
import {
  hasBulkStock,
  hasValueNamed,
  isPackageEmpty,
  isSpecEmpty,
  type OptionState,
  type PackageState,
  type ProductFormState,
  type SpecState,
  variantKey,
} from "@/lib/product-form";
import {
  DESCRIPTION_MAX_LENGTH,
  NAME_MAX_LENGTH,
  OPTION_NAME_MAX_LENGTH,
  OPTION_VALUE_MAX_LENGTH,
  PACKAGE_MAX_SIDE_CM,
  PACKAGE_MAX_WEIGHT_GRAMS,
} from "@/lib/product-limits";
import { normalizeText } from "@/lib/text";

/** Identifica cada campo no mapa de erros e no `data-field` da tela. */
export const FIELD = {
  name: "name",
  summary: "summary",
  description: "description",
  price: "price",
  combinations: "combinations",
  productionDays: "productionDays",
  bulkStock: "bulkStock",
  variants: "variants",
  specName: (key: string) => `spec:${key}:name`,
  specValue: (key: string) => `spec:${key}:value`,
  optionName: (key: string) => `option:${key}:name`,
  optionDraft: (key: string) => `option:${key}:draft`,
  value: (key: string) => `value:${key}`,
  variantStock: (key: string) => `variant:${key}:stock`,
  variantPrice: (key: string) => `variant:${key}:price`,
  package: (name: keyof PackageState) => `package:${name}`,
} as const;

export const PACKAGE_SIDES = [
  { name: "widthCm", label: "Largura (cm)", noun: "a largura" },
  { name: "heightCm", label: "Altura (cm)", noun: "a altura" },
  { name: "lengthCm", label: "Comprimento (cm)", noun: "o comprimento" },
] as const;

/** Na ordem da tela: o primeiro é o campo que recebe o foco. */
export type FieldErrors = ReadonlyMap<string, string>;

const count = new Intl.NumberFormat("pt-BR");

export function combinationCount(options: readonly OptionState[]): number {
  return options.reduce(
    (total, option) => total * Math.max(option.values.length, 1),
    1,
  );
}

function isValidPrice(text: string): boolean {
  const cents = parsePrice(text);
  return cents !== null && cents >= 1 && cents <= PRODUCT_MAX_PRICE_CENTS;
}

function priceMessage(label: string): string {
  return `Informe ${label} entre ${formatCents(1)} e ${formatCents(PRODUCT_MAX_PRICE_CENTS)}`;
}

export function stockError(text: string): string | null {
  const stock = parseInteger(text);
  return stock === null || stock > PRODUCT_MAX_STOCK
    ? `Informe o estoque entre 0 e ${count.format(PRODUCT_MAX_STOCK)}`
    : null;
}

type Fail = (field: string, message: string) => void;

function textError(
  text: string,
  label: string,
  max: number,
  required = true,
): string | null {
  const { length } = text.trim();
  if (required && length === 0) return `Informe ${label}`;
  return length > max ? `Use até ${count.format(max)} caracteres` : null;
}

function checkSpec(
  spec: SpecState,
  previous: readonly SpecState[],
  fail: Fail,
): void {
  if (isSpecEmpty(spec)) return;
  const nameError = textError(
    spec.name,
    "o nome",
    PRODUCT_SPEC_NAME_MAX_LENGTH,
  );
  const name = normalizeText(spec.name.trim());
  if (nameError) fail(FIELD.specName(spec.key), nameError);
  else if (previous.some((item) => normalizeText(item.name.trim()) === name)) {
    fail(FIELD.specName(spec.key), "Já existe uma linha com este nome");
  }
  const valueError = textError(
    spec.value,
    "o valor",
    PRODUCT_SPEC_VALUE_MAX_LENGTH,
  );
  if (valueError) fail(FIELD.specValue(spec.key), valueError);
}

function checkOption(
  option: OptionState,
  previous: readonly OptionState[],
  fail: Fail,
): void {
  const nameError = textError(
    option.name,
    "o nome da opção",
    OPTION_NAME_MAX_LENGTH,
  );
  const name = normalizeText(option.name.trim());
  if (nameError) fail(FIELD.optionName(option.key), nameError);
  else if (previous.some((item) => normalizeText(item.name.trim()) === name)) {
    fail(FIELD.optionName(option.key), "Já existe uma opção com este nome");
  }

  option.values.forEach((value, index) => {
    const error = textError(value.name, "o valor", OPTION_VALUE_MAX_LENGTH);
    const before = { ...option, values: option.values.slice(0, index) };
    if (error) fail(FIELD.value(value.key), error);
    else if (hasValueNamed(before, value.name)) {
      fail(FIELD.value(value.key), "Este valor está repetido");
    }
  });

  if (option.draft.trim() !== "" && hasValueNamed(option, option.draft)) {
    fail(FIELD.optionDraft(option.key), "Este valor já está na lista");
  } else if (option.values.length === 0) {
    fail(FIELD.optionDraft(option.key), "Adicione pelo menos um valor");
  }
}

function checkVariants(state: ProductFormState, fail: Fail): void {
  const inStock = state.availability === ProductAvailability.IN_STOCK;
  const hasOptions = state.options.length > 0;
  if (hasBulkStock(state) && state.bulkStock.trim() !== "") {
    fail(FIELD.bulkStock, "Aplique o estoque ou apague este campo");
  }
  if (
    hasOptions &&
    state.status === ProductStatus.PUBLISHED &&
    !state.variants.some((variant) => variant.active)
  ) {
    fail(
      FIELD.variants,
      "Para publicar, deixe pelo menos uma combinação à venda",
    );
  }
  for (const variant of state.variants) {
    const key = variantKey(variant);
    const error = inStock ? stockError(variant.stock) : null;
    if (error) fail(FIELD.variantStock(key), error);
    if (
      hasOptions &&
      variant.price.trim() !== "" &&
      !isValidPrice(variant.price)
    ) {
      fail(FIELD.variantPrice(key), priceMessage("o preço"));
    }
  }
}

function checkPackage(value: PackageState, fail: Fail): void {
  if (isPackageEmpty(value)) return;
  const weight = parseInteger(value.weightGrams);
  if (weight === null || weight < 1 || weight > PACKAGE_MAX_WEIGHT_GRAMS) {
    fail(
      FIELD.package("weightGrams"),
      `Informe o peso em gramas inteiros, até ${count.format(PACKAGE_MAX_WEIGHT_GRAMS)}`,
    );
  }
  for (const { name, noun } of PACKAGE_SIDES) {
    const side = parseMeasure(value[name]);
    if (side === null || side <= 0 || side > PACKAGE_MAX_SIDE_CM) {
      fail(
        FIELD.package(name),
        `Informe ${noun}, até ${PACKAGE_MAX_SIDE_CM} cm`,
      );
    }
  }
}

/** As regras da API, com a mensagem no campo que resolve o problema. */
export function validateProduct(state: ProductFormState): FieldErrors {
  const errors = new Map<string, string>();
  const fail: Fail = (field, message) => {
    errors.set(field, message);
  };

  const nameError = textError(state.name, "o nome do produto", NAME_MAX_LENGTH);
  if (nameError) fail(FIELD.name, nameError);
  const summaryError = textError(
    state.summary,
    "o resumo",
    PRODUCT_SUMMARY_MAX_LENGTH,
    false,
  );
  if (summaryError) fail(FIELD.summary, summaryError);
  const descriptionError = textError(
    state.description,
    "a descrição",
    DESCRIPTION_MAX_LENGTH,
    false,
  );
  if (descriptionError) fail(FIELD.description, descriptionError);
  if (!isValidPrice(state.price)) {
    fail(FIELD.price, priceMessage("o preço do produto"));
  }

  state.specs.forEach((spec, index) => {
    checkSpec(spec, state.specs.slice(0, index), fail);
  });
  state.options.forEach((option, index) => {
    checkOption(option, state.options.slice(0, index), fail);
  });
  const total = combinationCount(state.options);
  const tooMany = total > PRODUCT_MAX_VARIANTS;
  if (tooMany) {
    fail(
      FIELD.combinations,
      `São ${total} combinações, e o limite é ${PRODUCT_MAX_VARIANTS}. Remova alguns valores para continuar.`,
    );
  }

  const minDays =
    state.availability === ProductAvailability.MADE_TO_ORDER ? 1 : 0;
  const days = parseInteger(state.productionDays);
  if (days === null || days < minDays || days > PRODUCT_MAX_PRODUCTION_DAYS) {
    fail(
      FIELD.productionDays,
      `Informe o prazo entre ${minDays} e ${PRODUCT_MAX_PRODUCTION_DAYS} dias`,
    );
  }

  if (!tooMany) checkVariants(state, fail);
  checkPackage(state.package, fail);
  return errors;
}
