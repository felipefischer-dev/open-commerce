import {
  DeliveryMethod,
  formatPostalCode,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  isValidPostalCode,
  isValidState,
  normalizeDocument,
  normalizePhone,
  normalizePostalCode,
} from "@open-commerce/shared";
import { MAX_LENGTHS } from "./order-input";
import {
  CITY_MAX_LENGTH,
  INVALID_POSTAL_CODE,
  parseDestination,
} from "./quote-input";
import type {
  CheckoutQuote,
  DeliveryOption,
  Destination,
  OrderInput,
  PostalAddress,
} from "./types";

/** O que a pessoa digitou, na ordem da tela. */
export interface CheckoutFields {
  name: string;
  email: string;
  phone: string;
  /** Como foi digitado, com ou sem traço. */
  postalCode: string;
  city: string;
  state: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  document: string;
  note: string;
}

export type FieldName = keyof CheckoutFields;
/** Os campos que a busca do CEP preenche. */
type FoundField = keyof PostalAddress;

export interface CheckoutForm extends CheckoutFields {
  /** Digitados à mão: a resposta da busca não passa por cima. */
  byHand: readonly FoundField[];
  /** Para onde calcular a entrega. Null: ainda não se sabe. */
  destination: Destination | null;
  /** O CEP do carrinho que já veio para cá. */
  cartPostalCode: string;
  /** A entrega escolhida, como estava na hora da escolha. */
  option: DeliveryOption | null;
}

export type CheckoutErrors = Partial<Record<FieldName | "option", string>>;

export const EMPTY_FORM: CheckoutForm = {
  name: "",
  email: "",
  phone: "",
  postalCode: "",
  city: "",
  state: "",
  street: "",
  number: "",
  complement: "",
  district: "",
  document: "",
  note: "",
  byHand: [],
  destination: null,
  cartPostalCode: "",
  option: null,
};

const FOUND_FIELDS: readonly FoundField[] = [
  "street",
  "district",
  "city",
  "state",
];

/** Na ordem da tela: o foco vai para o primeiro com erro. */
export const FIELD_ORDER: readonly (FieldName | "option")[] = [
  "name",
  "email",
  "phone",
  "postalCode",
  "city",
  "state",
  "option",
  "street",
  "number",
  "complement",
  "district",
  "document",
  "note",
];

function isFound(field: FieldName): field is FoundField {
  return (FOUND_FIELDS as readonly string[]).includes(field);
}

export function changeField(
  form: CheckoutForm,
  field: Exclude<FieldName, "postalCode">,
  value: string,
): CheckoutForm {
  const byHand =
    isFound(field) && !form.byHand.includes(field)
      ? [...form.byHand, field]
      : form.byHand;
  return { ...form, [field]: value, byHand };
}

/**
 * CEP novo: some o que a busca do anterior preencheu. A cidade e o estado saem
 * mesmo digitados, porque são do CEP; a rua e o bairro digitados ficam.
 */
export function changePostalCode(
  form: CheckoutForm,
  postalCode: string,
): CheckoutForm {
  if (
    normalizePostalCode(postalCode) === normalizePostalCode(form.postalCode)
  ) {
    return { ...form, postalCode };
  }
  const keep = (field: "street" | "district") =>
    form.byHand.includes(field) ? form[field] : "";
  return {
    ...form,
    postalCode,
    street: keep("street"),
    district: keep("district"),
    city: "",
    state: "",
    byHand: form.byHand.filter(
      (field) => field === "street" || field === "district",
    ),
    // No meio da digitação, vale o destino anterior até o novo ser achado.
    destination: postalCode.trim() === "" ? null : form.destination,
  };
}

/** Passa o destino para o orçamento quando os três campos estão completos. */
export function settleDestination(form: CheckoutForm): CheckoutForm {
  const destination = parseDestination({
    postalCode: normalizePostalCode(form.postalCode),
    city: form.city,
    state: form.state,
  });
  const same = JSON.stringify(destination) === JSON.stringify(form.destination);
  return same ? form : { ...form, destination };
}

/** Traz o CEP informado no carrinho, uma vez para cada CEP. */
export function takeCartDestination(
  form: CheckoutForm,
  saved: Destination | null,
): CheckoutForm {
  if (!saved || saved.postalCode === form.cartPostalCode) return form;
  const { postalCode, city, state } = saved;
  return {
    ...changePostalCode(form, formatPostalCode(postalCode)),
    city,
    state,
    destination: saved,
    cartPostalCode: postalCode,
  };
}

/** Resposta da busca. A de um CEP que a pessoa já trocou não vale. */
export function fillAddress(
  form: CheckoutForm,
  postalCode: string,
  found: PostalAddress,
): CheckoutForm {
  if (normalizePostalCode(form.postalCode) !== postalCode) return form;
  const filled = { ...form };
  for (const field of FOUND_FIELDS) {
    // Vazio na resposta: cidade de CEP único não tem rua nem bairro.
    if (form.byHand.includes(field) || found[field] === "") continue;
    filled[field] = found[field];
  }
  return settleDestination(filled);
}

export function needsAddress(option: DeliveryOption | null): boolean {
  return option !== null && option.method !== DeliveryMethod.PICKUP;
}

export function needsDocument(option: DeliveryOption | null): boolean {
  return option?.method === DeliveryMethod.CARRIER;
}

const REQUIRED: Partial<Record<FieldName, string>> = {
  name: "Informe o seu nome.",
  email: "Informe o seu e-mail.",
  phone: "Informe o telefone com o DDD.",
  postalCode: INVALID_POSTAL_CODE,
  city: "Informe a cidade.",
  state: "Escolha o estado.",
  street: "Informe a rua.",
  number: "Informe o número ou S/N.",
  district: "Informe o bairro.",
  document: "Informe o CPF ou CNPJ para o envio.",
};

const MAX: Partial<Record<FieldName, number>> = {
  ...MAX_LENGTHS,
  city: CITY_MAX_LENGTH,
};

const RULES: Partial<Record<FieldName, (text: string) => string | null>> = {
  email: (text) =>
    isValidEmail(text) ? null : "Confira o e-mail, como nome@exemplo.com.br.",
  phone: (text) =>
    isValidPhone(normalizePhone(text))
      ? null
      : "Confira o telefone, com o DDD.",
  postalCode: (text) =>
    isValidPostalCode(normalizePostalCode(text)) ? null : INVALID_POSTAL_CODE,
  state: (text) => (isValidState(text) ? null : "Escolha o estado."),
  document: (text) =>
    isValidDocument(normalizeDocument(text))
      ? null
      : "Confira o número: ele não é válido.",
};

/** Erro de um campo, ou null. Vazio só é erro no envio, com `required`. */
export function fieldError(
  field: FieldName,
  value: string,
  required = false,
): string | null {
  const text = value.trim();
  if (text === "") return (required && REQUIRED[field]) || null;
  const max = MAX[field];
  if (max !== undefined && text.length > max) {
    return `Use até ${max} caracteres.`;
  }
  return RULES[field]?.(text) ?? null;
}

const CONTACT: readonly FieldName[] = ["name", "email", "phone", "note"];
const ADDRESS: readonly FieldName[] = [
  "postalCode",
  "city",
  "state",
  "street",
  "number",
  "complement",
  "district",
];

/** Todos de uma vez, só dos campos que a entrega escolhida pede. */
export function findErrors(
  form: CheckoutForm,
  option: DeliveryOption | null,
  /** Há entrega para escolher; sem nenhuma, falta o CEP. */
  hasOptions: boolean,
): CheckoutErrors {
  const errors: CheckoutErrors = {};
  const check = (field: FieldName) => {
    const error = fieldError(field, form[field], true);
    if (error) errors[field] = error;
  };
  CONTACT.forEach(check);
  if (needsAddress(option)) ADDRESS.forEach(check);
  if (needsDocument(option)) check("document");
  if (option === null) {
    if (hasOptions) errors.option = "Escolha a forma de entrega.";
    if (!hasOptions || form.postalCode.trim() !== "") check("postalCode");
    if (!errors.postalCode && !hasOptions) {
      check("city");
      check("state");
    }
  }
  return errors;
}

/** O pedido, só com o que a entrega escolhida precisa. */
export function toOrderInput(
  form: CheckoutForm,
  option: DeliveryOption,
  { items }: Pick<CheckoutQuote, "items">,
): Omit<OrderInput, "idempotencyKey"> {
  const line = (text: string) => text.trim();
  return {
    items: items.map(({ slug, variantId, quantity, unitPriceCents }) => ({
      slug,
      variantId,
      quantity,
      unitPriceCents,
    })),
    customer: {
      name: line(form.name),
      email: line(form.email).toLowerCase(),
      phone: normalizePhone(form.phone),
      document: needsDocument(option) ? normalizeDocument(form.document) : "",
    },
    deliveryOptionId: option.id,
    deliveryPriceCents: option.priceCents,
    address: needsAddress(option)
      ? {
          postalCode: normalizePostalCode(form.postalCode),
          city: line(form.city),
          state: form.state,
          street: line(form.street),
          number: line(form.number),
          complement: line(form.complement),
          district: line(form.district),
        }
      : null,
    note: line(form.note),
  };
}
