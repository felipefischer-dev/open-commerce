const graphemes = new Intl.Segmenter("pt-BR", { granularity: "grapheme" });

/** Primeira letra do primeiro e do último nome. Sem letras, o primeiro sinal. */
export function initials(name: string): string {
  const clean = name.normalize("NFC").trim();
  const letters = clean
    .split(/\s+/)
    .map((word) => word.match(/\p{L}/u)?.[0])
    .filter((letter) => letter !== undefined);
  const [first] = letters;
  if (first === undefined) {
    const [sign] = graphemes.segment(clean);
    return sign?.segment ?? "";
  }
  const last = letters.length > 1 ? (letters.at(-1) ?? "") : "";
  return `${first}${last}`.toLocaleUpperCase("pt-BR");
}
