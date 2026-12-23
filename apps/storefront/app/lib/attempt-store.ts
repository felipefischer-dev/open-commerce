import { createBrowserStore } from "./browser-store";
import {
  NO_ATTEMPTS,
  type OrderAttempts,
  parseAttempts,
} from "./order-attempt";

/** Só nesta aba, e sem nenhum dado de quem compra. */
export const attemptStore = createBrowserStore<OrderAttempts>({
  storage: () => window.sessionStorage,
  key: "pedido:v1",
  parse: parseAttempts,
  empty: NO_ATTEMPTS,
});
