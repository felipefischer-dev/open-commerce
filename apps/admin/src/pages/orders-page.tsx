import type { OrderStatus } from "@open-commerce/shared";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router";
import { LoadError } from "@/components/load-error";
import { OrderFilters } from "@/components/orders/order-filters";
import { OrderPagination } from "@/components/orders/order-pagination";
import { OrderRow } from "@/components/orders/order-row";
import { RefreshError } from "@/components/refresh-error";
import { Button } from "@/components/ui/button";
import { useOrderFilter } from "@/hooks/use-order-filter";
import { OrderListState, orderListState } from "@/lib/order-filter";
import type { OrderPageData } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useOrders } from "@/queries/orders.queries";

const count = new Intl.NumberFormat("pt-BR");

function summary({ total }: OrderPageData, state: OrderListState): string {
  switch (state) {
    case OrderListState.NEVER_SOLD:
      return "";
    case OrderListState.NO_RESULTS:
      return "Nenhum pedido encontrado com estes filtros.";
    case OrderListState.PAGE_TOO_HIGH:
      return "Esta página não existe mais. A lista ficou menor.";
    case OrderListState.FILLED:
      return `${count.format(total)} ${total === 1 ? "pedido" : "pedidos"}`;
  }
}

function NeverSold() {
  return (
    <div className="mt-6 rounded-lg border bg-card px-6 py-10 text-center">
      <p className="font-medium">Os pedidos aparecem aqui</p>
      <p className="mx-auto mt-2 max-w-prose text-muted-foreground">
        Para receber o primeiro, publique um produto e ligue pelo menos uma
        forma de entrega.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Button asChild className="h-11">
          <Link to="/entregas">Configurar entregas</Link>
        </Button>
        <Button asChild variant="outline" className="h-11 bg-card">
          <Link to="/produtos">Ver produtos</Link>
        </Button>
      </div>
    </div>
  );
}

export function OrdersPage() {
  const filter = useOrderFilter();
  const { search: listSearch } = useLocation();
  const { data, error, refetch, isPlaceholderData } = useOrders({
    variables: filter.query,
  });
  const status = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  // Enquanto a busca nova carrega, a tela ainda mostra a resposta anterior.
  const state = data
    ? orderListState(data, filter.query, isPlaceholderData)
    : null;

  // A página nova começa do alto da lista, com o foco junto.
  useEffect(() => {
    if (!moved.current || isPlaceholderData || !(data || error)) return;
    moved.current = false;
    if (data) status.current?.focus();
  }, [isPlaceholderData, data, error]);

  // Quem voltou aos filtros não quer mais o foco na lista.
  function search(text: string): void {
    moved.current = false;
    filter.search(text);
  }

  function filterBy(status: OrderStatus | null): void {
    moved.current = false;
    filter.filterBy(status);
  }

  /** O botão some com os filtros: o foco vai para o resultado. */
  function clear(): void {
    moved.current = true;
    filter.clear();
  }

  function goToPage(page: number): void {
    moved.current = true;
    filter.goToPage(page);
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">Pedidos</h1>
      {state === OrderListState.NEVER_SOLD ? (
        <NeverSold />
      ) : (
        <OrderFilters
          text={filter.text}
          status={filter.query.status}
          counts={data?.counts}
          onSearch={search}
          onFilter={filterBy}
        />
      )}
      {error && !data ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p
          ref={status}
          role="status"
          tabIndex={-1}
          className="mt-6 scroll-mt-4 text-sm text-muted-foreground outline-none empty:mt-0"
        >
          {data && state ? summary(data, state) : "Carregando os pedidos…"}
        </p>
      )}
      {error && data ? (
        <RefreshError
          consequence="A lista pode estar desatualizada."
          onRetry={() => refetch()}
        />
      ) : null}
      {state === OrderListState.NO_RESULTS ? (
        <Button variant="outline" className="mt-4 h-11" onClick={clear}>
          Limpar filtros
        </Button>
      ) : null}
      {state === OrderListState.PAGE_TOO_HIGH ? (
        <Button
          variant="outline"
          className="mt-4 h-11"
          onClick={() => goToPage(1)}
        >
          Ir para a primeira página
        </Button>
      ) : null}
      {data && state === OrderListState.FILLED ? (
        <div
          aria-busy={isPlaceholderData}
          className={cn(
            "transition-opacity",
            isPlaceholderData && "opacity-60",
          )}
        >
          <ul className="mt-2 divide-y rounded-lg border bg-card">
            {data.items.map((order) => (
              <li key={order.id}>
                <OrderRow order={order} search={listSearch} />
              </li>
            ))}
          </ul>
          {data.pageCount > 1 ? (
            <OrderPagination
              page={filter.query.page}
              pageCount={data.pageCount}
              onChange={goToPage}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
}
