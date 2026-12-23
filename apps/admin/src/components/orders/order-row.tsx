import { DELIVERY_METHOD_LABELS, formatCents } from "@open-commerce/shared";
import { Link } from "react-router";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { formatDateTime } from "@/lib/dates";
import { listState } from "@/lib/order-filter";
import { itemCountText } from "@/lib/orders";
import type { OrderSummary } from "@/lib/types";

export function OrderRow({
  order,
  search,
}: {
  order: OrderSummary;
  /** Os filtros da lista, para o pedido saber para onde voltar. */
  search: string;
}) {
  return (
    <Link
      to={`/pedidos/${order.id}`}
      state={listState(search)}
      className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-md px-4 py-3 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:grid-cols-[3.5rem_minmax(0,1fr)_12rem_7rem_9.5rem] md:items-center"
    >
      <span className="text-base font-semibold tabular-nums">
        <span className="sr-only">Pedido </span>
        {order.number}
      </span>
      <span className="col-span-2 row-start-2 min-w-0 md:col-span-1 md:row-start-auto">
        <span className="line-clamp-2 text-base font-medium wrap-anywhere">
          {order.customerName}
        </span>
        <span className="block text-muted-foreground">
          {formatDateTime(order.createdAt)}
        </span>
      </span>
      <span className="col-span-2 text-muted-foreground md:col-span-1">
        <span className="md:block">{itemCountText(order.itemCount)}</span>
        <span className="md:hidden">, </span>
        <span className="md:block">
          {DELIVERY_METHOD_LABELS[order.deliveryMethod]}
        </span>
      </span>
      <span className="col-span-2 text-base font-medium tabular-nums md:col-span-1 md:text-right">
        {formatCents(order.totalCents)}
      </span>
      <span className="col-start-2 row-start-1 justify-self-end md:col-start-auto md:row-start-auto md:justify-self-start md:pl-2">
        <OrderStatusBadge status={order.status} />
      </span>
    </Link>
  );
}
