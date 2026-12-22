/** Mesma chave de comparação da API: ignora acentos e maiúsculas. */
export function normalizeText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Todas as palavras da busca aparecem no texto, em qualquer ordem. */
export function matchesSearch(text: string, search: string): boolean {
  const target = normalizeText(text);
  return normalizeText(search)
    .split(/\s+/)
    .every((word) => target.includes(word));
}
