import { OrderStatus } from "@open-commerce/shared";
import type { Order } from "./types";

const FAST_MS = 10_000;
const SLOW_MS = 30_000;
/** Quem paga com Pix costuma terminar antes disso. */
const FAST_UNTIL_MS = 5 * 60_000;
/**
 * A API ainda aceita por 15 minutos o pagamento feito dentro do prazo. A folga é
 * para a última conferência dela.
 */
const LATE_MS = 15 * 60_000 + 2 * 60_000;

/** Passou a hora de o pagamento aparecer sozinho. */
export function isConfirmationOver(expiresAt: string, now: number): boolean {
  return now >= Date.parse(expiresAt) + LATE_MS;
}

/**
 * Quanto esperar até ler o pedido de novo; null: não ler mais. Todos os
 * horários são do servidor. O fim do prazo e o da tolerância têm a sua leitura.
 */
export function nextReadDelay({
  order: { status, expiresAt },
  openedAt,
  readAt,
  now,
}: {
  order: Pick<Order, "status" | "expiresAt">;
  /** Quando a página abriu. */
  openedAt: number;
  readAt: number;
  now: number;
}): number | null {
  if (status !== OrderStatus.AWAITING_PAYMENT || expiresAt === null) {
    return null;
  }
  const end = Date.parse(expiresAt);
  if (isConfirmationOver(expiresAt, readAt)) return null;
  const open = readAt < end;
  const fast = open && readAt - openedAt < FAST_UNTIL_MS;
  const next = readAt + (fast ? FAST_MS : SLOW_MS);
  return Math.max(0, Math.min(next, open ? end : end + LATE_MS) - now);
}
