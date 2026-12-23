import { OrderStatus } from "@open-commerce/shared";
import type { Order } from "./types";

const FAST_MS = 10_000;
const SLOW_MS = 30_000;
/** Quem paga com Pix costuma terminar antes disso. */
const FAST_UNTIL_MS = 5 * 60_000;

/**
 * Quanto esperar até ler o pedido de novo; null: não ler mais. Todos os
 * horários são do servidor. No fim do prazo há uma última leitura.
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
  if (readAt >= end) return null;
  const interval = readAt - openedAt < FAST_UNTIL_MS ? FAST_MS : SLOW_MS;
  return Math.max(0, Math.min(readAt + interval, end) - now);
}
