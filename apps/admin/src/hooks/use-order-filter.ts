import type { OrderStatus } from "@open-commerce/shared";
import { useEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import {
  cleanSearch,
  type OrderQuery,
  readOrderQuery,
  toSearchParams,
} from "@/lib/order-filter";

const TYPING_PAUSE_MS = 400;

/**
 * Filtro da lista, guardado na URL. O campo de busca lê do estado local, porque
 * a URL só muda quando a pessoa para de digitar.
 */
export function useOrderFilter() {
  const { key } = useLocation();
  const [params, setParams] = useSearchParams();
  const query = readOrderQuery(params);
  const [text, setText] = useState(query.q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latest = useRef({ query, setParams });
  const ownChange = useRef(false);
  const seenKey = useRef(key);

  useEffect(() => {
    latest.current = { query, setParams };
  });

  useEffect(() => {
    if (seenKey.current === key) return;
    seenKey.current = key;
    if (ownChange.current) {
      ownChange.current = false;
      return;
    }
    // Navegação de fora, como o link do menu ou voltar: a URL manda.
    clearTimeout(timer.current);
    setText(latest.current.query.q);
  }, [key]);

  // Sem isso, abrir um pedido logo após digitar traria a lista de volta.
  useEffect(() => () => clearTimeout(timer.current), []);

  function go(changes: Partial<OrderQuery>, replace: boolean): void {
    ownChange.current = true;
    latest.current.setParams(
      toSearchParams({ ...latest.current.query, ...changes }),
      { replace, preventScrollReset: true },
    );
  }

  function search(next: string): void {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const q = cleanSearch(next);
      if (q !== latest.current.query.q) go({ q, page: 1 }, true);
    }, TYPING_PAUSE_MS);
  }

  /** Leva junto a busca que ainda esperava a pausa. */
  function filterBy(status: OrderStatus | null): void {
    clearTimeout(timer.current);
    go({ status, q: cleanSearch(text), page: 1 }, true);
  }

  function clear(): void {
    clearTimeout(timer.current);
    setText("");
    go({ status: null, q: "", page: 1 }, true);
  }

  return {
    query,
    text,
    search,
    filterBy,
    clear,
    /** Entra no histórico: voltar retorna à página anterior. */
    goToPage: (page: number) => go({ page }, false),
  };
}
