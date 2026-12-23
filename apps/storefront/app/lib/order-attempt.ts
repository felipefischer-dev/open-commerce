/**
 * A chave que impede o mesmo pedido de ser criado duas vezes. Nada do que a
 * pessoa digitou é guardado: só a chave e uma marca do conteúdo.
 */
export interface OrderAttempt {
  key: string;
  /** Muda quando qualquer dado do pedido muda. */
  mark: string;
  createdAt: number;
  /** O último envio ficou sem resposta: o pedido pode existir. */
  unsure: boolean;
}

/** O pedido dura uma hora: perto do fim, a mesma chave devolveria um vencido. */
const MAX_AGE_MS = 50 * 60_000;

type Random = Pick<Crypto, "getRandomValues"> &
  Partial<Pick<Crypto, "randomUUID">>;

/** Em http, fora da própria máquina, o navegador não oferece `randomUUID`. */
export function newKey(random: Random = globalThis.crypto): string {
  if (random.randomUUID) return random.randomUUID();
  const bytes = random.getRandomValues(new Uint8Array(16));
  // Os dígitos que dizem "UUID versão 4", como a API confere.
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return hex
    .join("")
    .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/**
 * Resumo de 53 bits (cyrb53), feito com a chave: curto demais para voltar ao
 * que foi digitado. `crypto.subtle` também não existe em http.
 */
function digest(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    a = Math.imul(a ^ code, 2654435761);
    b = Math.imul(b ^ code, 1597334677);
  }
  a =
    Math.imul(a ^ (a >>> 16), 2246822507) ^
    Math.imul(b ^ (b >>> 13), 3266489909);
  b =
    Math.imul(b ^ (b >>> 16), 2246822507) ^
    Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (b & 0x1fffff) + (a >>> 0)).toString(36);
}

function isFresh({ createdAt }: OrderAttempt, now: number): boolean {
  // Relógio atrasado no meio do caminho também conta como velha.
  return now >= createdAt && now - createdAt < MAX_AGE_MS;
}

/** Mesmo conteúdo, mesma chave; conteúdo novo ou chave velha, outra. */
export function nextAttempt(
  previous: OrderAttempt | null,
  content: string,
  now: number,
  createKey: () => string = newKey,
): OrderAttempt {
  if (
    previous &&
    isFresh(previous, now) &&
    previous.mark === digest(previous.key + content)
  ) {
    return previous;
  }
  const key = createKey();
  return { key, mark: digest(key + content), createdAt: now, unsure: false };
}

/** Um envio de há pouco pode ter virado pedido sem a pessoa saber. */
export function mayHaveOrder(
  attempt: OrderAttempt | null,
  now: number,
): boolean {
  return attempt?.unsure === true && isFresh(attempt, now);
}

/** O que está guardado. Null quando não serve. */
export function parseAttempt(text: string): OrderAttempt | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  if (!("key" in value && "mark" in value)) return null;
  if (!("createdAt" in value && "unsure" in value)) return null;
  const { key, mark, createdAt, unsure } = value;
  return typeof key === "string" &&
    typeof mark === "string" &&
    typeof createdAt === "number" &&
    typeof unsure === "boolean"
    ? { key, mark, createdAt, unsure }
    : null;
}
