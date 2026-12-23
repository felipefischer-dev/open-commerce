/** Mesma chave de comparação da API: ignora acentos e maiúsculas. */
export function normalizeText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * Mesma comparação que a API faz com nomes de uma linha, como os da ficha:
 * espaços repetidos contam como um.
 */
export function lineKey(value: string): string {
  return normalizeText(value.trim().replace(/\s+/g, " "));
}

/** Todas as palavras da busca aparecem no texto, em qualquer ordem. */
export function matchesSearch(text: string, search: string): boolean {
  const target = normalizeText(text);
  return normalizeText(search)
    .split(/\s+/)
    .every((word) => target.includes(word));
}
