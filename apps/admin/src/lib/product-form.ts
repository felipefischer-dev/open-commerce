import {
  formatCents,
  PRODUCT_MAX_OPTION_VALUES,
  PRODUCT_MAX_OPTIONS,
  PRODUCT_MAX_SPECS,
  PRODUCT_MAX_STOCK,
  ProductAvailability,
  ProductStatus,
} from "@open-commerce/shared";
import { parseInteger, parseMeasure, parsePrice } from "@/lib/numbers";
import { normalizeText } from "@/lib/text";
import type { Product } from "@/lib/types";
import type { CreateProductPayload } from "@/requests/products.requests";

export interface ValueState {
  key: string;
  name: string;
}

export interface OptionState {
  key: string;
  name: string;
  values: ValueState[];
  /** Valor digitado e ainda não adicionado. */
  draft: string;
}

/** Presa aos valores pela chave: renomear não muda de qual variação se trata. */
export interface VariantState {
  id?: string;
  valueKeys: string[];
  price: string;
  stock: string;
  active: boolean;
}

export interface PackageState {
  weightGrams: string;
  widthCm: string;
  heightCm: string;
  lengthCm: string;
}

/** Uma linha da ficha. */
export interface SpecState {
  key: string;
  name: string;
  value: string;
}

/** O formulário como está na tela: números ficam no texto digitado. */
export interface ProductFormState {
  name: string;
  summary: string;
  description: string;
  specs: SpecState[];
  price: string;
  status: ProductStatus;
  availability: ProductAvailability;
  productionDays: string;
  package: PackageState;
  options: OptionState[];
  variants: VariantState[];
  /** "Estoque para todas" digitado e ainda não aplicado. */
  bulkStock: string;
}

const EMPTY_PACKAGE: PackageState = {
  weightGrams: "",
  widthCm: "",
  heightCm: "",
  lengthCm: "",
};

let lastKey = 0;

export function newKey(): string {
  lastKey += 1;
  return `n${lastKey}`;
}

function newVariant(valueKeys: string[]): VariantState {
  return { valueKeys, price: "", stock: "0", active: true };
}

export function emptyForm(): ProductFormState {
  return {
    name: "",
    summary: "",
    description: "",
    specs: [],
    price: "",
    status: ProductStatus.DRAFT,
    availability: ProductAvailability.IN_STOCK,
    productionDays: "0",
    package: EMPTY_PACKAGE,
    options: [],
    variants: [newVariant([])],
    bulkStock: "",
  };
}

function measureText(value: number): string {
  return String(value).replace(".", ",");
}

export function fromProduct(product: Product): ProductFormState {
  const options = product.options.map((option, optionIndex) => ({
    key: `o${optionIndex}`,
    name: option.name,
    values: option.values.map((name, index) => ({
      key: `o${optionIndex}v${index}`,
      name,
    })),
    draft: "",
  }));
  const variants = product.variants.map((variant) => ({
    id: variant.id,
    valueKeys: variant.optionValues.flatMap(
      (name, index) =>
        options[index]?.values.find((value) => value.name === name)?.key ?? [],
    ),
    price: variant.priceCents === null ? "" : formatCents(variant.priceCents),
    stock: String(variant.stock),
    active: variant.active,
  }));
  return {
    name: product.name,
    summary: product.summary,
    description: product.description,
    specs: product.specs.map(({ name, value }, index) => ({
      key: `s${index}`,
      name,
      value,
    })),
    price: formatCents(product.priceCents),
    status: product.status,
    availability: product.availability,
    productionDays: String(product.productionDays),
    package: product.package
      ? {
          weightGrams: String(product.package.weightGrams),
          widthCm: measureText(product.package.widthCm),
          heightCm: measureText(product.package.heightCm),
          lengthCm: measureText(product.package.lengthCm),
        }
      : EMPTY_PACKAGE,
    options,
    variants: arrange(options, variants),
    bulkStock: "",
  };
}

/** Sob encomenda o estoque nem aparece: um texto inválido ali não pode travar. */
function payloadStock(text: string): number {
  const stock = parseInteger(text) ?? 0;
  return stock <= PRODUCT_MAX_STOCK ? stock : 0;
}

/** Só para um estado sem erros de validação. */
export function toPayload(state: ProductFormState): CreateProductPayload {
  const hasOptions = state.options.length > 0;
  return {
    name: state.name.trim(),
    summary: state.summary.trim(),
    description: state.description.trim(),
    specs: state.specs
      .filter((spec) => !isSpecEmpty(spec))
      .map(({ name, value }) => ({ name: name.trim(), value: value.trim() })),
    status: state.status,
    availability: state.availability,
    priceCents: parsePrice(state.price) ?? 0,
    productionDays: parseInteger(state.productionDays) ?? 0,
    package: isPackageEmpty(state.package)
      ? null
      : {
          weightGrams: parseInteger(state.package.weightGrams) ?? 0,
          widthCm: parseMeasure(state.package.widthCm) ?? 0,
          heightCm: parseMeasure(state.package.heightCm) ?? 0,
          lengthCm: parseMeasure(state.package.lengthCm) ?? 0,
        },
    options: state.options.map((option) => ({
      name: option.name.trim(),
      values: option.values.map((value) => value.name.trim()),
    })),
    variants: state.variants.map((variant) => ({
      ...(variant.id === undefined ? {} : { id: variant.id }),
      optionValues: valuesOf(state.options, variant).map((value) =>
        value.name.trim(),
      ),
      priceCents: hasOptions ? parsePrice(variant.price) : null,
      stock: payloadStock(variant.stock),
      // Sem opções não há o que desligar: a situação do produto já decide.
      active: hasOptions ? variant.active : true,
    })),
  };
}

export function isPackageEmpty(value: PackageState): boolean {
  return Object.values(value).every((text) => text.trim() === "");
}

/** Uma linha em branco não é erro: fica de fora do envio. */
export function isSpecEmpty({ name, value }: SpecState): boolean {
  return name.trim() === "" && value.trim() === "";
}

export function addSpec(
  state: ProductFormState,
  name: string,
  key: string = newKey(),
): ProductFormState {
  if (state.specs.length >= PRODUCT_MAX_SPECS) return state;
  return { ...state, specs: [...state.specs, { key, name, value: "" }] };
}

export function patchSpec(
  state: ProductFormState,
  key: string,
  patch: Partial<Pick<SpecState, "name" | "value">>,
): ProductFormState {
  return {
    ...state,
    specs: state.specs.map((spec) =>
      spec.key === key ? { ...spec, ...patch } : spec,
    ),
  };
}

export function removeSpec(
  state: ProductFormState,
  key: string,
): ProductFormState {
  return { ...state, specs: state.specs.filter((spec) => spec.key !== key) };
}

export function variantKey(variant: Pick<VariantState, "valueKeys">): string {
  return [...variant.valueKeys].sort().join("|");
}

function valuesOf(
  options: readonly OptionState[],
  variant: VariantState,
): ValueState[] {
  return options.flatMap((option) =>
    option.values.filter((value) => variant.valueKeys.includes(value.key)),
  );
}

/** Nome da combinação na tela, como "Azul / P". */
export function variantLabel(
  options: readonly OptionState[],
  variant: VariantState,
): string {
  return valuesOf(options, variant)
    .map((value) => value.name.trim() || "Sem nome")
    .join(" / ");
}

/**
 * Uma variação por combinação, na ordem das opções. Quem já existe fica com os
 * dados; quem falta entra zerada. Opção ainda sem valores não conta.
 */
function arrange(
  options: readonly OptionState[],
  variants: readonly VariantState[],
): VariantState[] {
  const existing = new Map(
    variants.map((variant) => [variantKey(variant), variant]),
  );
  const combinations = options
    .filter((option) => option.values.length > 0)
    .reduce<string[][]>(
      (rows, option) =>
        rows.flatMap((row) =>
          option.values.map((value) => [...row, value.key]),
        ),
      [[]],
    );
  return combinations.map((valueKeys) => {
    const kept = existing.get(variantKey({ valueKeys }));
    return kept ? { ...kept, valueKeys } : newVariant(valueKeys);
  });
}

function withOptions(
  state: ProductFormState,
  options: OptionState[],
  variants: VariantState[] = state.variants,
): ProductFormState {
  return { ...state, options, variants: arrange(options, variants) };
}

function changeOption(
  state: ProductFormState,
  optionKey: string,
  change: (option: OptionState) => OptionState,
): OptionState[] {
  return state.options.map((option) =>
    option.key === optionKey ? change(option) : option,
  );
}

function dropKey(variants: readonly VariantState[], key: string) {
  return variants
    .filter((variant) => variant.valueKeys.includes(key))
    .map((variant) => ({
      ...variant,
      valueKeys: variant.valueKeys.filter((item) => item !== key),
    }));
}

/** A opção nasce sem valores; as variações só mudam quando o primeiro chega. */
export function addOption(
  state: ProductFormState,
  name: string,
  key: string = newKey(),
): ProductFormState {
  if (state.options.length >= PRODUCT_MAX_OPTIONS) return state;
  return {
    ...state,
    options: [...state.options, { key, name, values: [], draft: "" }],
  };
}

export function patchOption(
  state: ProductFormState,
  optionKey: string,
  patch: Partial<Pick<OptionState, "name" | "draft">>,
): ProductFormState {
  return {
    ...state,
    options: changeOption(state, optionKey, (option) => ({
      ...option,
      ...patch,
    })),
  };
}

/** Os dados do primeiro valor ficam; os dos outros valores somem. */
export function removeOption(
  state: ProductFormState,
  optionKey: string,
): ProductFormState {
  const option = state.options.find(({ key }) => key === optionKey);
  const options = state.options.filter(({ key }) => key !== optionKey);
  const first = option?.values[0];
  const variants = first ? dropKey(state.variants, first.key) : state.variants;
  return withOptions(
    state,
    options,
    options.length === 0
      ? variants.map((variant) => ({ ...variant, active: true }))
      : variants,
  );
}

export function addValue(
  state: ProductFormState,
  optionKey: string,
  name: string,
  key: string = newKey(),
): ProductFormState {
  const option = state.options.find((item) => item.key === optionKey);
  if (!option || option.values.length >= PRODUCT_MAX_OPTION_VALUES) {
    return state;
  }
  const variants =
    option.values.length === 0
      ? state.variants.map((variant) => ({
          ...variant,
          valueKeys: [...variant.valueKeys, key],
        }))
      : state.variants;
  return withOptions(
    state,
    changeOption(state, optionKey, (item) => ({
      ...item,
      values: [...item.values, { key, name }],
    })),
    variants,
  );
}

export function hasValueNamed(option: OptionState, name: string): boolean {
  const wanted = normalizeText(name.trim());
  return option.values.some(
    (value) => normalizeText(value.name.trim()) === wanted,
  );
}

/** Transforma o texto digitado em valor. Um repetido continua no campo. */
export function commitDraft(
  state: ProductFormState,
  optionKey: string,
): ProductFormState {
  const option = state.options.find(({ key }) => key === optionKey);
  if (!option || option.draft === "") return state;
  const name = option.draft.trim();
  if (name !== "" && hasValueNamed(option, name)) return state;
  const cleared = patchOption(state, optionKey, { draft: "" });
  return name === "" ? cleared : addValue(cleared, optionKey, name);
}

export function renameValue(
  state: ProductFormState,
  optionKey: string,
  valueKey: string,
  name: string,
): ProductFormState {
  return {
    ...state,
    options: changeOption(state, optionKey, (option) => ({
      ...option,
      values: option.values.map((value) =>
        value.key === valueKey ? { ...value, name } : value,
      ),
    })),
  };
}

/** Tirar o único valor não perde nada: os dados esperam o próximo valor. */
export function removeValue(
  state: ProductFormState,
  optionKey: string,
  valueKey: string,
): ProductFormState {
  const option = state.options.find(({ key }) => key === optionKey);
  if (!option) return state;
  return withOptions(
    state,
    changeOption(state, optionKey, (item) => ({
      ...item,
      values: item.values.filter((value) => value.key !== valueKey),
    })),
    option.values.length === 1
      ? dropKey(state.variants, valueKey)
      : state.variants,
  );
}

export function patchVariant(
  state: ProductFormState,
  key: string,
  patch: Partial<Pick<VariantState, "price" | "stock" | "active">>,
): ProductFormState {
  return {
    ...state,
    variants: state.variants.map((variant) =>
      variantKey(variant) === key ? { ...variant, ...patch } : variant,
    ),
  };
}

/** O campo "Estoque para todas" só existe com mais de uma combinação. */
export function hasBulkStock(state: ProductFormState): boolean {
  return (
    state.availability === ProductAvailability.IN_STOCK &&
    state.variants.length > 1
  );
}

export function setAllStock(
  state: ProductFormState,
  stock: string,
): ProductFormState {
  return {
    ...state,
    variants: state.variants.map((variant) => ({ ...variant, stock })),
    bulkStock: "",
  };
}

/** Zero dias só existe na pronta entrega; sob encomenda, a pessoa informa. */
export function setAvailability(
  state: ProductFormState,
  availability: ProductAvailability,
): ProductFormState {
  const days = state.productionDays.trim();
  const madeToOrder = availability === ProductAvailability.MADE_TO_ORDER;
  let productionDays = state.productionDays;
  if (madeToOrder && days === "0") productionDays = "";
  if (!madeToOrder && days === "") productionDays = "0";
  return { ...state, availability, productionDays };
}

function withStock(variants: readonly VariantState[]): VariantState[] {
  return variants.filter((variant) => (parseInteger(variant.stock) ?? 0) > 0);
}

/** Variações com estoque que somem junto com o valor. */
export function stockLostWithValue(
  state: ProductFormState,
  optionKey: string,
  valueKey: string,
): VariantState[] {
  const option = state.options.find(({ key }) => key === optionKey);
  if (!option || option.values.length <= 1) return [];
  return withStock(
    state.variants.filter((variant) => variant.valueKeys.includes(valueKey)),
  );
}

/** Variações com estoque que somem junto com a opção. */
export function stockLostWithOption(
  state: ProductFormState,
  optionKey: string,
): VariantState[] {
  const first = state.options.find(({ key }) => key === optionKey)?.values[0];
  if (!first) return [];
  return withStock(
    state.variants.filter((variant) => !variant.valueKeys.includes(first.key)),
  );
}
