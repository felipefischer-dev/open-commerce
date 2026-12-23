/**
 * A chave que impede o mesmo pedido de ser criado duas vezes. Nada do que a
 * pessoa digitou é guardado: só a chave e uma marca do conteúdo.
 */
export interface OrderAttempt {
  key: string;
  /** Muda quando qualquer dado do pedido muda. */
  mark: string;
  createdAt: number;
}

/**
 * As dúvidas, envios que ficaram sem resposta, ficam à parte do de agora: mudar
 * os dados troca a chave, mas não desfaz o pedido que a anterior pode ter criado.
 */
export interface OrderAttempts {
  last: OrderAttempt | null;
  doubts: readonly OrderAttempt[];
}

export const NO_ATTEMPTS: OrderAttempts = { last: null, doubts: [] };

/** O pedido dura uma hora: perto do fim, a mesma chave devolveria um vencido. */
const MAX_AGE_MS = 50 * 60_000;
/** Depois disto, o pedido que talvez exista já venceu. */
const DOUBT_MS = 60 * 60_000;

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

function isFresh(
  { createdAt }: { createdAt: number },
  now: number,
  maxAgeMs: number,
): boolean {
  // Relógio atrasado no meio do caminho também conta como velho.
  return now >= createdAt && now - createdAt < maxAgeMs;
}

function isSame({ key, mark }: OrderAttempt, content: string): boolean {
  return mark === digest(key + content);
}

/**
 * A chave que este conteúdo usaria de novo, ou null: seria outro pedido. Quem
 * muda os dados e volta atrás repete o envio que ficou em dúvida.
 */
export function repeatedKey(
  { last, doubts }: OrderAttempts,
  content: string,
  now: number,
): string | null {
  const known = last ? [last, ...doubts] : doubts;
  const same = known.find(
    (attempt) => isFresh(attempt, now, MAX_AGE_MS) && isSame(attempt, content),
  );
  return same?.key ?? null;
}

/** Envios de há pouco que podem ter virado pedido sem a pessoa saber. */
export function openDoubts(
  { doubts }: OrderAttempts,
  now: number,
): readonly OrderAttempt[] {
  return doubts.filter((doubt) => isFresh(doubt, now, DOUBT_MS));
}

/** Nenhum dos envios em dúvida tem estes dados. */
export function isUnlikeDoubts(
  attempts: OrderAttempts,
  content: string,
  now: number,
): boolean {
  return openDoubts(attempts, now).every((doubt) => !isSame(doubt, content));
}

export interface StartedAttempt {
  key: string;
  /** Um envio igual ficou sem resposta: o pedido pode ser antigo. */
  wasUnsure: boolean;
  attempts: OrderAttempts;
}

/** Mesmo conteúdo, mesma chave. Até a resposta chegar, o envio é uma dúvida. */
export function startAttempt(
  previous: OrderAttempts,
  content: string,
  now: number,
  createKey: () => string = newKey,
): StartedAttempt {
  const repeated = repeatedKey(previous, content, now);
  const key = repeated ?? createKey();
  const doubts = openDoubts(previous, now);
  const doubt = doubts.find((entry) => entry.key === key);
  // Recusado, o pedido não existe: a hora dele é a deste envio. Na dúvida, vale
  // a do primeiro, que pode ter criado o pedido.
  const createdAt = doubt?.createdAt ?? now;
  const last = { key, mark: digest(key + content), createdAt };
  return {
    key,
    wasUnsure: doubt !== undefined,
    attempts: { last, doubts: doubt ? doubts : [...doubts, last] },
  };
}

/** A API respondeu sobre este envio: ele não é mais uma dúvida. */
export function settleAttempt(
  { last, doubts }: OrderAttempts,
  key: string,
  created: boolean,
): OrderAttempts {
  return {
    // O pedido já existe: comprar o mesmo de novo é outro pedido.
    last: created && last?.key === key ? null : last,
    doubts: doubts.filter((doubt) => doubt.key !== key),
  };
}

function isAttempt(value: unknown): value is OrderAttempt {
  return (
    typeof value === "object" &&
    value !== null &&
    "key" in value &&
    "mark" in value &&
    "createdAt" in value &&
    typeof value.key === "string" &&
    typeof value.mark === "string" &&
    typeof value.createdAt === "number"
  );
}

/** O que está guardado. O que não serve é ignorado. */
export function parseAttempts(text: string): OrderAttempts {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return NO_ATTEMPTS;
  }
  if (typeof value !== "object" || value === null) return NO_ATTEMPTS;
  return {
    last: "last" in value && isAttempt(value.last) ? value.last : null,
    doubts:
      "doubts" in value && Array.isArray(value.doubts)
        ? value.doubts.filter(isAttempt)
        : [],
  };
}
