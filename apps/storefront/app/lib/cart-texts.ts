import type { CartItem, QuotedItem } from "./types";

/** "1 item", "3 itens". Conta unidades. */
export function unitsLabel(units: number): string {
  return units === 1 ? "1 item" : `${units} itens`;
}

/** O carrinho inteiro na mensagem para a loja. Sem o nome, vai o endereço. */
export function cartMessage(
  items: readonly CartItem[],
  quoted: ReadonlyMap<string, QuotedItem>,
): string {
  const lines = items.map(({ slug, variantId, quantity }) => {
    const known = quoted.get(variantId);
    const name = known?.name || slug;
    const variant = known?.variantLabel ? ` (${known.variantLabel})` : "";
    return `${quantity} × ${name}${variant}`;
  });
  return ["Olá! Quero pedir:", ...lines].join("\n");
}
