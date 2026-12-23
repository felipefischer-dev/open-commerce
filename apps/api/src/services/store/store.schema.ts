import {
  isHexColor,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  normalizeDocument,
  normalizePhone,
  STORE_ABOUT_MAX_LENGTH,
  STORE_ADDRESS_MAX_LENGTH,
  STORE_EMAIL_MAX_LENGTH,
  STORE_INTRO_MAX_LENGTH,
  STORE_LEGAL_NAME_MAX_LENGTH,
  STORE_NAME_MAX_LENGTH,
  STORE_PAYMENT_INFO_MAX_LENGTH,
  STORE_PHOTO_ALT_MAX_LENGTH,
  STORE_RETURN_POLICY_MAX_LENGTH,
  STORE_SHIPPING_INFO_MAX_LENGTH,
  STORE_TAGLINE_MAX_LENGTH,
  StoreImageSlot,
  StoreTheme,
} from "@open-commerce/shared";
import { z } from "zod";
import { toOneLine } from "../../utils/text.js";

/** Texto que pode ficar em branco: a loja esconde a linha. */
function optionalText(label: string, max: number) {
  return z
    .string(`Informe ${label}`)
    .trim()
    .max(max, `Use até ${max} caracteres em: ${label}`);
}

function lineOfText(label: string, max: number) {
  return optionalText(label, max).overwrite(toOneLine);
}

function color(label: string) {
  const message = `Escolha ${label} no formato #1e3a5f`;
  return z.string(message).trim().toLowerCase().refine(isHexColor, message);
}

const nameMessage = "Informe o nome da loja";
const revisionMessage = "Informe a revisão da loja";

export const saveStoreSchema = z.object(
  {
    name: optionalText("o nome da loja", STORE_NAME_MAX_LENGTH).min(
      1,
      nameMessage,
    ),
    theme: z.enum(StoreTheme, "Tema inválido"),
    colors: z.object(
      {
        primary: color("a cor dos botões"),
        background: color("a cor de fundo"),
      },
      "Informe as cores da loja",
    ),
    document: z
      .string("Informe o CPF ou CNPJ")
      .transform(normalizeDocument)
      .refine(
        (value) => value === "" || isValidDocument(value),
        "Confira o CPF ou CNPJ: os números não batem",
      ),
    address: optionalText("o endereço", STORE_ADDRESS_MAX_LENGTH),
    email: optionalText("o e-mail", STORE_EMAIL_MAX_LENGTH).refine(
      (value) => value === "" || isValidEmail(value),
      "Confira o e-mail, como contato@minhaloja.com.br",
    ),
    whatsapp: z
      .string("Informe o WhatsApp")
      .transform(normalizePhone)
      .refine(
        (value) => value === "" || isValidPhone(value),
        "Informe o WhatsApp com DDD, como (11) 98765-4321",
      ),
    returnPolicy: optionalText(
      "trocas e devoluções",
      STORE_RETURN_POLICY_MAX_LENGTH,
    ),
    // Ausente mantém o que está salvo.
    legalName: lineOfText(
      "a razão social",
      STORE_LEGAL_NAME_MAX_LENGTH,
    ).optional(),
    tagline: lineOfText(
      "a frase de abertura",
      STORE_TAGLINE_MAX_LENGTH,
    ).optional(),
    intro: optionalText("o texto de apoio", STORE_INTRO_MAX_LENGTH).optional(),
    about: optionalText(
      "a história da loja",
      STORE_ABOUT_MAX_LENGTH,
    ).optional(),
    coverAlt: lineOfText(
      "a descrição da foto de capa",
      STORE_PHOTO_ALT_MAX_LENGTH,
    ).optional(),
    aboutPhotoAlt: lineOfText(
      "a descrição da foto da história",
      STORE_PHOTO_ALT_MAX_LENGTH,
    ).optional(),
    paymentInfo: lineOfText(
      "o pagamento",
      STORE_PAYMENT_INFO_MAX_LENGTH,
    ).optional(),
    shippingInfo: lineOfText(
      "o frete",
      STORE_SHIPPING_INFO_MAX_LENGTH,
    ).optional(),
    /** A que veio na leitura. */
    revision: z.number(revisionMessage).int().min(0, revisionMessage),
  },
  "Informe os dados da loja",
);

export type SaveStoreInput = z.infer<typeof saveStoreSchema>;

export const storeImageParamsSchema = z.object({
  slot: z.enum(StoreImageSlot, "Foto da loja inválida"),
});
