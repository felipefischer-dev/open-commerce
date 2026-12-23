import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { LoadError } from "@/components/load-error";
import { OrderDetails } from "@/components/orders/order-details";
import { OrderItems } from "@/components/orders/order-items";
import { OrderNextStep } from "@/components/orders/order-next-step";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { RefreshError } from "@/components/refresh-error";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/dates";
import { listUrl } from "@/lib/order-filter";
import { useOrder } from "@/queries/orders.queries";

function OrderLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { state } = useLocation();
  return (
    <>
      <Link
        to={listUrl(state)}
        className="-mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm pr-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft aria-hidden className="size-4" />
        Pedidos
      </Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </>
  );
}

/** Endereço digitado errado (400) e pedido que não existe (404) dão no mesmo. */
function isNotFound(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 400)
  );
}

export function OrderPage() {
  const { id = "" } = useParams();
  const { data: order, error, refetch } = useOrder({ variables: id });

  if (order) {
    return (
      <OrderLayout title={`Pedido ${order.number}`}>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <OrderStatusBadge status={order.status} />
          <p className="text-sm text-muted-foreground">
            Feito em {formatDateTime(order.createdAt)}
          </p>
        </div>
        {error ? (
          <RefreshError
            consequence="Este pedido pode estar desatualizado."
            onRetry={() => refetch()}
          />
        ) : null}
        <OrderNextStep
          key={order.id}
          order={order}
          onReload={async () => {
            const { data } = await refetch({ throwOnError: true });
            return data ?? order;
          }}
        />
        <div className="mt-8 grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_19rem]">
          <OrderItems order={order} />
          <OrderDetails order={order} />
        </div>
      </OrderLayout>
    );
  }
  if (isNotFound(error)) {
    return (
      <OrderLayout title="Pedido não encontrado">
        <p className="mt-3 text-muted-foreground">
          Confira se o endereço está completo ou busque o pedido pelo número.
        </p>
        <Button asChild className="mt-6 h-11">
          <Link to="/pedidos">Ver todos os pedidos</Link>
        </Button>
      </OrderLayout>
    );
  }
  return (
    <OrderLayout title="Pedido">
      {error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando o pedido…
        </p>
      )}
    </OrderLayout>
  );
}
