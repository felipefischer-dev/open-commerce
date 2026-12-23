import { ShopperError, UNCERTAIN_ORDER } from "./shopper-error";
import type { OrderInput, PlacedOrder } from "./types";

/** Texto da API, que não manda um código para este caso. */
const BEING_CREATED = "Seu pedido está sendo criado";
const WAITS_MS = [1_000, 2_000, 3_000, 4_000];

function isBeingCreated(error: ShopperError): boolean {
  return error.message.startsWith(BEING_CREATED);
}

/** O pedido pode existir, mesmo com o erro. */
export function isUncertain(error: ShopperError): boolean {
  return error.message === UNCERTAIN_ORDER || isBeingCreated(error);
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

/**
 * Manda o pedido. Se um envio igual ainda está criando, espera e pergunta de
 * novo com a mesma chave, que devolve o pedido pronto.
 */
export async function sendUntilCreated(
  send: (input: OrderInput, signal: AbortSignal) => Promise<PlacedOrder>,
  input: OrderInput,
  signal: AbortSignal,
  waits: readonly number[] = WAITS_MS,
): Promise<PlacedOrder> {
  for (const ms of waits) {
    try {
      return await send(input, signal);
    } catch (error) {
      if (!(error instanceof ShopperError) || signal.aborted) throw error;
      if (!isBeingCreated(error)) throw error;
      await wait(ms, signal);
    }
  }
  return send(input, signal);
}
