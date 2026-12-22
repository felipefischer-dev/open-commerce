import {
  isHexColor,
  isValidDocument,
  isValidEmail,
  isValidPhone,
  normalizeDocument,
  normalizePhone,
  STORE_ADDRESS_MAX_LENGTH,
  STORE_EMAIL_MAX_LENGTH,
  STORE_NAME_MAX_LENGTH,
  STORE_RETURN_POLICY_MAX_LENGTH,
  StoreTheme,
} from "@open-commerce/shared";
import { z } from "zod";

/** Texto que pode ficar em branco: a loja esconde a linha. */
function optionalText(label: string, max: number) {
  return z
    .string(`Informe ${label}`)
    .trim()
    .max(max, `Use até ${max} caracteres em: ${label}`);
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
    /** A que veio na leitura. */
    revision: z.number(revisionMessage).int().min(0, revisionMessage),
  },
  "Informe os dados da loja",
);

export type SaveStoreInput = z.infer<typeof saveStoreSchema>;
