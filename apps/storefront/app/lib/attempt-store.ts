import { createBrowserStore } from "./browser-store";
import { type OrderAttempt, parseAttempt } from "./order-attempt";

/** Só nesta aba, e sem nenhum dado de quem compra. */
export const attemptStore = createBrowserStore<OrderAttempt | null>({
  storage: () => window.sessionStorage,
  key: "pedido:v1",
  parse: parseAttempt,
  empty: null,
});
