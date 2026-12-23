import { OrderStatus } from "@open-commerce/shared";
import { keepPreviousData } from "@tanstack/react-query";
import { createMutation, createQuery } from "react-query-kit";
import type { OrderQuery } from "@/lib/order-filter";
import { queryClient } from "@/lib/query-client";
import type { Order, OrderPageData } from "@/lib/types";
import { useProduct, useProducts } from "@/queries/products.queries";
import {
  type AdvanceOrderPayload,
  OrdersRequests,
} from "@/requests/orders.requests";

const REFRESH_MS = 60_000;

/** Com a aba escondida, o intervalo para; ao voltar, a leitura é na hora. */
export const useOrders = createQuery<OrderPageData, OrderQuery>({
  queryKey: ["orders", "list"],
  fetcher: (query) => OrdersRequests.listOrders(query),
  placeholderData: keepPreviousData,
  refetchInterval: REFRESH_MS,
  refetchOnWindowFocus: true,
});

export const useOrder = createQuery<Order, string>({
  queryKey: ["orders", "detail"],
  fetcher: (id) => OrdersRequests.readOrder(id),
  refetchInterval: REFRESH_MS,
  refetchOnWindowFocus: true,
});

export const useAdvanceOrder = createMutation({
  mutationFn: ({ id, ...payload }: AdvanceOrderPayload & { id: string }) =>
    OrdersRequests.advanceOrder(id, payload),
  onSuccess: async (order: Order) => {
    const queryKey = useOrder.getKey(order.id);
    // Uma leitura que saiu antes traria a situação antiga de volta.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<Order>(queryKey, order);
    queryClient.invalidateQueries({ queryKey: useOrders.getKey() });
    if (order.status === OrderStatus.CANCELED) {
      // As unidades voltaram ao estoque, e a revisão do produto mudou.
      queryClient.invalidateQueries({ queryKey: useProducts.getKey() });
      queryClient.invalidateQueries({ queryKey: useProduct.getKey() });
    }
  },
});
