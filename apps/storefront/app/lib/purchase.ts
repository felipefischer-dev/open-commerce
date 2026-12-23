import type { Store } from "./types";

export interface PurchaseFact {
  title: string;
  text: string;
  to?: string;
}

/** O que a pessoa precisa saber antes de pagar. A desistência é lei. */
export function purchaseFacts({
  paymentInfo,
  shippingInfo,
}: Pick<Store, "paymentInfo" | "shippingInfo">): PurchaseFact[] {
  const facts: PurchaseFact[] = [];
  if (paymentInfo) facts.push({ title: "Pagamento", text: paymentInfo });
  if (shippingInfo) facts.push({ title: "Frete", text: shippingInfo });
  facts.push({
    title: "7 dias para desistir",
    text: "Contados do dia em que você recebe, com o dinheiro de volta, inclusive o frete.",
    to: "/trocas",
  });
  return facts;
}

export function hasContact({
  whatsapp,
  email,
}: Pick<Store, "whatsapp" | "email">): boolean {
  return whatsapp !== "" || email !== "";
}
