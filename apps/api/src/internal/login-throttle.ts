import { httpError } from "../utils/errors.js";

/**
 * Limite de senhas erradas no login. Os contadores ficam na memória do
 * processo: reiniciar a API zera, e uma segunda instância contaria à parte.
 */
const WINDOW_MS = 15 * 60 * 1000;

/** Erros aceitos dentro da janela antes de bloquear. */
const MAX_PER_LOGIN_AND_IP = 5;
/** Um endereço testando várias contas. */
const MAX_PER_IP = 20;
/** Uma conta atacada de vários endereços. */
const MAX_PER_LOGIN = 30;

type Counter = { count: number; expiresAt: number };

const counters = new Map<string, Counter>();
let nextPruneAt = 0;

function pruneExpired(now: number): void {
  if (now < nextPruneAt) return;
  for (const [key, counter] of counters) {
    if (counter.expiresAt <= now) counters.delete(key);
  }
  nextPruneAt = now + WINDOW_MS;
}

function activeCounter(key: string, now: number): Counter {
  const current = counters.get(key);
  if (current && current.expiresAt > now) return current;
  const created = { count: 0, expiresAt: now + WINDOW_MS };
  counters.set(key, created);
  return created;
}

function blockedError(waitMs: number) {
  const minutes = Math.ceil(waitMs / 60_000);
  const unit = minutes === 1 ? "minuto" : "minutos";
  return httpError(
    429,
    `Muitas tentativas de login. Tente de novo em ${minutes} ${unit}.`,
  );
}

/**
 * Conta a tentativa antes de a senha ser conferida, para que pedidos em
 * paralelo não passem todos juntos pelo limite. Lança 429 quando bloqueado;
 * uma tentativa recusada não conta e não estende o bloqueio.
 * Devolve a função que o login certo chama para não ser contado como erro.
 */
export function reserveLoginAttempt(login: string, ip: string): () => void {
  const now = Date.now();
  pruneExpired(now);

  const pairKey = `pair:${login}:${ip}`;
  const rules = [
    { key: pairKey, max: MAX_PER_LOGIN_AND_IP },
    { key: `ip:${ip}`, max: MAX_PER_IP },
    { key: `login:${login}`, max: MAX_PER_LOGIN },
  ];

  const waits = rules.flatMap(({ key, max }) => {
    const counter = counters.get(key);
    if (!counter || counter.expiresAt <= now || counter.count < max) return [];
    return [counter.expiresAt - now];
  });
  if (waits.length > 0) throw blockedError(Math.max(...waits));

  const reserved = rules.map(({ key }) => {
    const counter = activeCounter(key, now);
    counter.count += 1;
    return { key, counter };
  });

  return function releaseOnSuccess(): void {
    for (const { key, counter } of reserved) {
      // Quem acertou a senha recomeça do zero; o resto devolve só esta vez.
      counter.count = key === pairKey ? 0 : counter.count - 1;
      if (counter.count <= 0 && counters.get(key) === counter) {
        counters.delete(key);
      }
    }
  };
}

/**
 * Tira o bloqueio da conta depois de uma senha nova. O contador do IP
 * fica, porque o endereço pode ter errado outras contas. O login não
 * tem ":", então o prefixo não alcança outra conta.
 */
export function clearLoginAttempts(login: string): void {
  const loginKey = `login:${login}`;
  const pairPrefix = `pair:${login}:`;
  for (const key of [...counters.keys()]) {
    if (key === loginKey || key.startsWith(pairPrefix)) counters.delete(key);
  }
}
