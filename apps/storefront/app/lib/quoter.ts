import { ShopperError } from "./shopper-error";
import type { CheckoutQuote, QuoteInput } from "./types";

export interface QuoteState {
  /** O último que chegou; continua valendo na tela enquanto o novo não vem. */
  quote: CheckoutQuote | null;
  /** Para onde ele foi calculado. */
  destination: QuoteInput["destination"];
  loading: boolean;
  error: string | null;
}

export const NO_QUOTE: QuoteState = {
  quote: null,
  destination: null,
  loading: false,
  error: null,
};

const DELAY_MS = 350;

export interface Quoter {
  request(input: QuoteInput): void;
  /** Repete o último pedido, sem esperar. */
  retry(): void;
  cancel(): void;
}

/**
 * Junta mudanças seguidas em um pedido só e mostra apenas a resposta do mais
 * novo: a de um pedido antigo que demorou é descartada.
 */
export function createQuoter(
  ask: (input: QuoteInput, signal: AbortSignal) => Promise<CheckoutQuote>,
  show: (state: QuoteState) => void,
): Quoter {
  let state = NO_QUOTE;
  let last: QuoteInput | null = null;
  let controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  function update(changes: Partial<QuoteState>): void {
    state = { ...state, ...changes };
    show(state);
  }

  function stop(): void {
    clearTimeout(timer);
    controller.abort();
    controller = new AbortController();
  }

  async function run(input: QuoteInput, signal: AbortSignal): Promise<void> {
    try {
      const quote = await ask(input, signal);
      if (signal.aborted) return;
      const { destination } = input;
      update({ quote, destination, loading: false });
    } catch (error) {
      if (signal.aborted) return;
      const { message } =
        error instanceof ShopperError ? error : new ShopperError(0);
      update({ loading: false, error: message });
    }
  }

  function start(input: QuoteInput, delayMs: number): void {
    stop();
    last = input;
    const { signal } = controller;
    update({ loading: true, error: null });
    timer = setTimeout(() => run(input, signal), delayMs);
  }

  return {
    // O primeiro não tem o que juntar.
    request: (input) => start(input, state.quote ? DELAY_MS : 0),
    retry: () => last && start(last, 0),
    cancel() {
      stop();
      if (state.loading) update({ loading: false });
    },
  };
}
