import { OrderStatus } from "@open-commerce/shared";
import type { OrderPageData } from "@/lib/types";

export const SEARCH_MAX_LENGTH = 120;
const MAX_PAGE = 10_000;

export interface OrderQuery {
  status: OrderStatus | null;
  q: string;
  page: number;
}

/**
 * A API recusa caracteres de controle, que vêm de um texto colado, e acha o
 * número só pelos dígitos: "Pedido #1001" vira "1001".
 */
export function cleanSearch(text: string): string {
  const clean = text
    .replace(/[\t\r\n]+/g, " ")
    .replace(/\p{Cc}/gu, "")
    .trim()
    .slice(0, SEARCH_MAX_LENGTH)
    .trim();
  return /^(?:pedido\s*)?#?\s*(\d+)$/i.exec(clean)?.[1] ?? clean;
}

export function parseStatus(text: string | null): OrderStatus | null {
  return Object.values(OrderStatus).find((value) => value === text) ?? null;
}

/** O que não dá para entender vira o padrão, para um link torto ainda abrir. */
export function readOrderQuery(params: URLSearchParams): OrderQuery {
  const text = params.get("page") ?? "";
  const page = /^\d{1,5}$/.test(text) ? Number(text) : 1;
  return {
    status: parseStatus(params.get("status")),
    q: cleanSearch(params.get("q") ?? ""),
    page: page >= 1 && page <= MAX_PAGE ? page : 1,
  };
}

/** Só o que foge do padrão vai para a URL. */
export function toSearchParams({
  status,
  q,
  page,
}: OrderQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (q !== "") params.set("q", q);
  if (status) params.set("status", status);
  if (page > 1) params.set("page", String(page));
  return params;
}

/** O que a tela mostra no lugar da lista. */
export enum OrderListState {
  FILLED = "filled",
  NEVER_SOLD = "never_sold",
  NO_RESULTS = "no_results",
  PAGE_TOO_HIGH = "page_too_high",
}

export function countAll(counts: OrderPageData["counts"]): number {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}

export function orderListState(
  { items, total, counts }: OrderPageData,
  { q }: Pick<OrderQuery, "q">,
  /** A resposta ainda é a da busca anterior: não diz se a loja já vendeu. */
  isPrevious = false,
): OrderListState {
  if (items.length > 0) return OrderListState.FILLED;
  if (total > 0) return OrderListState.PAGE_TOO_HIGH;
  return !isPrevious && q === "" && countAll(counts) === 0
    ? OrderListState.NEVER_SOLD
    : OrderListState.NO_RESULTS;
}

/** `state` da navegação para um pedido: os filtros de onde a pessoa saiu. */
export function listState(search: string): { orderList: string } {
  return { orderList: search };
}

/** Endereço da lista ao voltar do pedido, com os mesmos filtros. */
export function listUrl(state: unknown): string {
  if (typeof state !== "object" || state === null) return "/pedidos";
  if (!("orderList" in state) || typeof state.orderList !== "string") {
    return "/pedidos";
  }
  const query = readOrderQuery(new URLSearchParams(state.orderList));
  const search = toSearchParams(query).toString();
  return search === "" ? "/pedidos" : `/pedidos?${search}`;
}
