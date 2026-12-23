import { useSyncExternalStore } from "react";
import { createBrowserStore } from "@/lib/browser-store";
import { type Cart, type CartChange, EMPTY_CART, parseCart } from "@/lib/cart";

const store = createBrowserStore<Cart>({
  storage: () => window.localStorage,
  // Mudou o formato, muda a versão: o carrinho antigo é ignorado.
  key: "carrinho:v1",
  parse: parseCart,
  empty: EMPTY_CART,
});

/** Null no servidor e até a página ganhar vida: ainda não se sabe. */
export function useCart(): Cart | null {
  return useSyncExternalStore(store.subscribe, store.read, () => null);
}

/**
 * Parte sempre do que está guardado agora, e não do que a tela mostra: outra
 * aba ou um clique rápido pode ter mudado. Devolve o aviso, quando há.
 */
export function changeCart(change: (cart: Cart) => CartChange): string | null {
  const { cart, notice } = change(store.read());
  store.write(cart);
  return notice;
}
