const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Centavos no formato brasileiro, como "R$ 1.234,56". */
export function formatCents(cents: number): string {
  return brl.format(cents / 100);
}
