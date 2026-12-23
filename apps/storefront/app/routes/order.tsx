import { useEffect } from "react";
import { data, useLocation } from "react-router";
import { OrderUnavailable } from "@/components/order-unavailable";
import { OrderView } from "@/components/order-view";
import { PageMeta } from "@/components/page-meta";
import { PageTitle } from "@/components/page-title";
import { useOrder } from "@/hooks/use-order";
import { notFound } from "@/lib/api.server";
import { keepPrivate } from "@/lib/order-pages.server";
import { cameFromPayment, formatMoment } from "@/lib/order-texts";
import { isOrderToken } from "@/lib/order-token";
import type { KnownOrder } from "@/lib/order-watcher";
import { ShopperError } from "@/lib/shopper-error";
import type { OrderReading } from "@/lib/types";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/order";

export const middleware: Route.MiddlewareFunction[] = [keepPrivate];

/** Só o 404 é pedido que não existe: com a API fora, ele continua valendo. */
export async function loader({ request, params }: Route.LoaderArgs) {
  if (!isOrderToken(params.token)) throw notFound();
  try {
    const order = await CheckoutRequests.readOrder(request, params.token);
    return data<OrderReading>({ order, now: Date.now() });
  } catch (error) {
    if (error instanceof ShopperError && error.status === 404) throw notFound();
    console.error("Não deu para ler um pedido na API.", error);
    return data<OrderReading>({ order: null, now: Date.now() }, 503);
  }
}

function KnownOrderPage({
  token,
  initial,
}: {
  token: string;
  initial: KnownOrder;
}) {
  const { order, now, refresh } = useOrder(token, initial);
  const { search } = useLocation();

  useEffect(() => {
    if (search === "") return;
    // Direto no histórico: pelo roteador, o pedido seria carregado de novo.
    const { history, location } = window;
    history.replaceState(history.state, "", location.pathname);
  }, [search]);

  return (
    <>
      <PageTitle title={`Pedido ${order.number}`}>
        <p className="text-muted-foreground label:text-lg">
          Feito em {formatMoment(order.createdAt)}
        </p>
      </PageTitle>
      <div className="px-(--gutter) pt-6 lg:pt-8 label:pt-8">
        <OrderView
          token={token}
          order={order}
          now={now}
          returned={cameFromPayment(search)}
          onRefresh={refresh}
        />
      </div>
    </>
  );
}

export default function OrderPage({
  loaderData,
  params,
}: Route.ComponentProps) {
  const { order, now } = loaderData;
  return (
    <>
      <PageMeta title={order ? `Pedido ${order.number}` : "Pedido"} noIndex />
      {/* Quem chega sem recarregar não recebe o cabeçalho da resposta. */}
      <meta name="referrer" content="no-referrer" />
      {order ? (
        <KnownOrderPage
          key={params.token}
          token={params.token}
          initial={{ order, now }}
        />
      ) : (
        <OrderUnavailable />
      )}
    </>
  );
}
