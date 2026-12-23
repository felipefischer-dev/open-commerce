import type { OrderStatus } from "@open-commerce/shared";
import { apiFetch } from "@/lib/api";
import type { OrderQuery } from "@/lib/order-filter";
import type { Order, OrderPageData } from "@/lib/types";

export interface AdvanceOrderPayload {
  /** A situação que a tela mostrava. */
  from: OrderStatus;
  /** Igual a `from` só para corrigir o rastreio de um pedido enviado. */
  to: OrderStatus;
  trackingCode?: string;
}

export async function listOrders({
  status,
  q,
  page,
}: OrderQuery): Promise<OrderPageData> {
  const query = new URLSearchParams({ q, page: String(page) });
  if (status) query.set("status", status);
  return apiFetch<OrderPageData>(`/orders?${query}`);
}

export async function readOrder(id: string): Promise<Order> {
  return apiFetch<Order>(`/orders/${encodeURIComponent(id)}`);
}

export async function advanceOrder(
  id: string,
  payload: AdvanceOrderPayload,
): Promise<Order> {
  return apiFetch<Order>(`/orders/${id}/status`, {
    method: "PUT",
    body: payload,
  });
}

export * as OrdersRequests from "./orders.requests";
