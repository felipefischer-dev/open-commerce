/** Chave de comparação que ignora acentos e maiúsculas. */
export function normalizeText(value: string): string {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
}

export function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

/** Trecho de URL a partir de um nome; `fallback` quando não sobra nenhuma letra. */
export function slugify(value: string, fallback: string): string {
  const slug = normalizeText(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug === "" ? fallback : slug;
}

/** Texto de uma linha: quebra e espaço repetido viram um espaço só. */
export function toOneLine(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}
