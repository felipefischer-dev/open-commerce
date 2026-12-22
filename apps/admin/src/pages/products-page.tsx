import { Link } from "react-router";
import { LoadError } from "@/components/load-error";
import { ProductFilters } from "@/components/products/product-filters";
import { ProductRow } from "@/components/products/product-row";
import { Button } from "@/components/ui/button";
import { useNotice } from "@/hooks/use-notice";
import { useProductFilter } from "@/hooks/use-product-filter";
import { matchesSearch } from "@/lib/text";
import type { ProductSummary } from "@/lib/types";
import { useProducts } from "@/queries/products.queries";

function ProductList({ products }: { products: ProductSummary[] }) {
  const [filter, setFilter] = useProductFilter();
  const found = products.filter(
    (product) =>
      (filter.status === null || product.status === filter.status) &&
      matchesSearch(product.name, filter.search),
  );

  return (
    <>
      <ProductFilters filter={filter} onChange={setFilter} />
      <p role="status" className="mt-6 text-sm text-muted-foreground">
        {found.length === 0
          ? "Nenhum produto encontrado com esta busca."
          : `${found.length} ${found.length === 1 ? "produto" : "produtos"}`}
      </p>
      {found.length === 0 ? (
        <Button
          variant="outline"
          className="mt-4 h-11"
          onClick={() => setFilter({ search: "", status: null })}
        >
          Mostrar todos os produtos
        </Button>
      ) : (
        <ul className="mt-2 divide-y rounded-lg border bg-card">
          {found.map((product) => (
            <li key={product.id}>
              <ProductRow product={product} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function EmptyList() {
  return (
    <div className="mt-6 rounded-lg border bg-card px-6 py-10 text-center">
      <p className="font-medium">Você ainda não tem produtos</p>
      <p className="mx-auto mt-2 max-w-prose text-muted-foreground">
        Comece com nome e preço. Ele fica em rascunho até você publicar.
      </p>
    </div>
  );
}

export function ProductsPage() {
  const notice = useNotice();
  const { data: products, error, refetch } = useProducts();

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Produtos</h1>
        <Button asChild className="h-11">
          <Link to="/produtos/novo">Cadastrar produto</Link>
        </Button>
      </div>
      <p role="status" className="text-success not-empty:mt-4">
        {notice}
      </p>
      {products ? (
        products.length > 0 ? (
          <ProductList products={products} />
        ) : (
          <EmptyList />
        )
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando os produtos…
        </p>
      )}
    </>
  );
}
