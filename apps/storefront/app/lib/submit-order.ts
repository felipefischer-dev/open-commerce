import { DeliveryMethod } from "@open-commerce/shared";
import type { QuoteResult } from "@/hooks/use-quote";
import type { Cart, CartChange } from "./cart";
import { hasProblem } from "./checkout-changes";
import {
  type CheckoutErrors,
  type CheckoutForm,
  findErrors,
  toOrderInput,
} from "./checkout-form";
import {
  type OrderAttempts,
  settleAttempt,
  startAttempt,
} from "./order-attempt";
import { isPayable } from "./order-texts";
import { isPaymentUrl } from "./payment-url";
import { sameDestination } from "./quote-checks";
import { isUncertain, sendUntilCreated } from "./send-order";
import { ShopperError, UNCERTAIN_ORDER } from "./shopper-error";
import type {
  CheckoutQuote,
  DeliveryOption,
  OrderInput,
  OrderReading,
  PlacedOrder,
} from "./types";

export const CHECKING =
  "Os valores ainda estão sendo conferidos. Veja o total e tente de novo.";

/** O que está na tela na hora do clique. */
export interface Draft {
  cart: Cart;
  form: CheckoutForm;
  quote: CheckoutQuote;
  /** Entre as do orçamento de agora. */
  option: DeliveryOption | null;
  /** Escolhida antes, esperando o endereço para voltar a valer. */
  waiting: DeliveryOption | null;
  result: Pick<QuoteResult, "destination" | "loading" | "error">;
  /** O CEP ainda está sendo buscado. */
  searching: boolean;
}

export interface SubmitScreen {
  invalid(errors: CheckoutErrors): void;
  /** `outdated`: os preços ou as entregas da tela não valem mais. */
  failed(message: string, outdated: boolean): void;
  /** Daqui em diante a tela mostra só o que foi enviado. */
  sending(draft: Draft): void;
}

export interface SubmitWorld {
  send(input: OrderInput, signal: AbortSignal): Promise<PlacedOrder>;
  readOrder(token: string, signal: AbortSignal): Promise<OrderReading>;
  attempts: { read(): OrderAttempts; write(attempts: OrderAttempts): void };
  changeCart(change: (cart: Cart) => CartChange): void;
  clearForm(): void;
  now(): number;
  createKey?: () => string;
  waits?: readonly number[];
  /** Troca o endereço da página, sem sair dela. */
  replaceUrl(path: string): void;
  /** Mostra o pedido no lugar desta página. Termina também se a pessoa desviar. */
  showOrder(path: string): Promise<void>;
  /** Sai da loja, ou recarrega tudo. */
  open(url: string): void;
  focusPage(): void;
}

export function orderContent(
  form: CheckoutForm,
  option: DeliveryOption,
  quote: CheckoutQuote,
): string {
  return JSON.stringify(toOrderInput(form, option, quote));
}

function isStale({ form, option, result, searching }: Draft): boolean {
  if (result.loading || result.error !== null || searching) return true;
  return (
    option?.method !== DeliveryMethod.PICKUP &&
    !sameDestination(form.destination, result.destination)
  );
}

export interface OrderSubmitter {
  submit(draft: Draft, screen: SubmitScreen): Promise<void>;
  /** O roteador começou a ir para esta página; null: continua na mesma. */
  goingTo(pathname: string | null): void;
  /** A pessoa saiu da página: a resposta não interessa mais. */
  stop(): void;
}

/** Do clique no botão até o pagamento. */
export function createOrderSubmitter(world: SubmitWorld): OrderSubmitter {
  /** Vale na hora: o segundo clique chega antes de a tela mudar. */
  let current: AbortController | null = null;
  /**
   * Para onde o roteador vai. O endereço da janela não serve: ele já é o do
   * pedido antes de a página abrir, e ainda não é o do link recém-clicado.
   */
  let heading: string | null = null;

  function wentElsewhere(path: string): boolean {
    return heading !== null && heading !== path;
  }

  /**
   * O pedido existe. Tudo o que não pode se perder vem antes de trocar de página:
   * o roteador recarrega o documento quando não consegue carregar a próxima.
   */
  async function finish(
    { token, paymentUrl }: PlacedOrder,
    { cart }: Draft,
    { key, wasUnsure }: { key: string; wasUnsure: boolean },
  ): Promise<void> {
    const path = `/pedido/${token}`;
    world.attempts.write(settleAttempt(world.attempts.read(), key, true));
    const bought = new Set(cart.map(({ variantId }) => variantId));
    world.changeCart((now) => ({
      cart: now.filter(({ variantId }) => !bought.has(variantId)),
      notice: null,
    }));
    world.clearForm();
    // No lugar desta: recarregar e o Voltar do Mercado Pago caem no pedido.
    world.replaceUrl(path);
    const pay =
      isPaymentUrl(paymentUrl) && (!wasUnsure || (await canPay(token)));
    // Quem clicou em outro link fica onde escolheu, antes e depois de abrir.
    if (wentElsewhere(path)) return;
    try {
      await world.showOrder(path);
    } catch {
      if (!wentElsewhere(path)) world.open(path);
      return;
    }
    if (wentElsewhere(path)) return;
    if (pay) world.open(paymentUrl);
    else world.focusPage();
  }

  /** O pedido de um envio antigo pode já estar pago. */
  async function canPay(token: string): Promise<boolean> {
    try {
      const { signal } = new AbortController();
      const { order, now } = await world.readOrder(token, signal);
      return order !== null && isPayable(order, now);
    } catch {
      return false;
    }
  }

  return {
    async submit(draft, screen) {
      const { form, option, waiting, quote } = draft;
      if (current || hasProblem(quote)) return;
      const errors = findErrors(
        form,
        option ?? waiting,
        quote.deliveryOptions.length > 0,
      );
      if (Object.keys(errors).length > 0) {
        screen.invalid(errors);
        return;
      }
      if (!option || isStale(draft)) {
        screen.failed(CHECKING, draft.result.error !== null);
        return;
      }

      const order = toOrderInput(form, option, quote);
      const attempt = startAttempt(
        world.attempts.read(),
        JSON.stringify(order),
        world.now(),
        world.createKey,
      );
      // Antes de mandar: se a página recarregar no meio, a chave é a mesma.
      world.attempts.write(attempt.attempts);
      const controller = new AbortController();
      const { signal } = controller;
      current = controller;
      screen.sending(draft);

      let placed: PlacedOrder;
      try {
        const input = { ...order, idempotencyKey: attempt.key };
        placed = await sendUntilCreated(world.send, input, signal, world.waits);
      } catch (error) {
        if (signal.aborted) return;
        current = null;
        const known =
          error instanceof ShopperError
            ? error
            : new ShopperError(0, UNCERTAIN_ORDER);
        if (!isUncertain(known)) {
          world.attempts.write(
            settleAttempt(world.attempts.read(), attempt.key, false),
          );
        }
        screen.failed(known.message, known.status === 409);
        return;
      }
      if (!signal.aborted) await finish(placed, draft, attempt);
    },
    goingTo(pathname) {
      heading = pathname;
    },
    stop() {
      current?.abort();
      current = null;
    },
  };
}
