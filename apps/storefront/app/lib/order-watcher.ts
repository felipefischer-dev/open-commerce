import { OrderStatus } from "@open-commerce/shared";
import { nextReadDelay } from "./order-polling";
import type { Order, OrderReading } from "./types";

export interface KnownOrder {
  order: Order;
  /** Hora do servidor. */
  now: number;
}

export interface OrderWatcher {
  /** Marca a próxima leitura. */
  wake(): void;
  /** A aba voltou a aparecer. */
  comeBack(): void;
  /** Lê já, em qualquer situação. */
  refresh(): void;
  stop(): void;
}

/**
 * Lê o pedido de novo enquanto ele espera o pagamento e a aba está à vista. Uma
 * leitura que falha não troca o que já está na tela.
 */
export function createOrderWatcher({
  initial,
  ask,
  show,
  isVisible,
}: {
  initial: KnownOrder;
  ask: (signal: AbortSignal) => Promise<OrderReading>;
  show: (known: KnownOrder) => void;
  isVisible: () => boolean;
}): OrderWatcher {
  let { order } = initial;
  let readAt = initial.now;
  /** Diferença entre o relógio do servidor e o do aparelho. */
  let skew = initial.now - Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reading: AbortController | null = null;

  async function read(): Promise<void> {
    const controller = new AbortController();
    reading?.abort();
    reading = controller;
    const { signal } = controller;
    let latest: Order | null = null;
    try {
      const answer = await ask(signal);
      latest = answer.order;
      if (!signal.aborted) skew = answer.now - Date.now();
    } catch {
      // Conta como leitura: a próxima espera a vez dela.
    }
    if (signal.aborted) return;
    reading = null;
    order = latest ?? order;
    readAt = Date.now() + skew;
    show({ order, now: readAt });
    wake();
  }

  function nextDelay(): number | null {
    const now = Date.now() + skew;
    return nextReadDelay({ order, openedAt: initial.now, readAt, now });
  }

  function wake(): void {
    clearTimeout(timer);
    if (reading) return;
    const delay = nextDelay();
    if (delay !== null) {
      timer = setTimeout(() => {
        // Escondida, para aqui: ao aparecer, `comeBack` marca de novo.
        if (isVisible()) void read();
      }, delay);
    }
  }

  return {
    wake,
    comeBack() {
      if (!isVisible()) return;
      // Ninguém mais lê sozinho, mas quem voltou à aba quer saber.
      const waiting = order.status === OrderStatus.AWAITING_PAYMENT;
      if (waiting && !reading && nextDelay() === null) void read();
      else wake();
    },
    refresh() {
      clearTimeout(timer);
      void read();
    },
    stop() {
      clearTimeout(timer);
      reading?.abort();
      reading = null;
    },
  };
}
