import { ProductStatus } from "@open-commerce/shared";
import { useEffect, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import type { ProductFilter } from "@/components/products/product-filters";

const TYPED = { typed: true };

function readFilter(params: URLSearchParams): ProductFilter {
  const status = params.get("status");
  return {
    search: params.get("q") ?? "",
    status:
      Object.values(ProductStatus).find((value) => value === status) ?? null,
  };
}

/**
 * Filtro da lista, guardado na URL. O campo lê do estado local porque a URL
 * muda numa transição, tarde demais para um campo de texto controlado.
 */
export function useProductFilter() {
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState(() => readFilter(params));
  const typedHere: unknown = state;

  useEffect(() => {
    // Navegação de fora, como o link Produtos do menu: a URL manda.
    if (typedHere === null) setFilter(readFilter(params));
  }, [params, typedHere]);

  function changeFilter(next: ProductFilter): void {
    setFilter(next);
    const query = new URLSearchParams();
    if (next.search.trim() !== "") query.set("q", next.search);
    if (next.status) query.set("status", next.status);
    setParams(query, {
      replace: true,
      preventScrollReset: true,
      state: TYPED,
    });
  }

  return [filter, changeFilter] as const;
}
