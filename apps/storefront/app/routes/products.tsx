import { Link } from "react-router";
import { PageMeta } from "@/components/page-meta";
import { PageTitle } from "@/components/page-title";
import { ProductGrid } from "@/components/product-grid";
import { notFound } from "@/lib/api.server";
import { countLabel } from "@/lib/product-texts";
import { CatalogRequests } from "@/requests/catalog.requests.server";
import type { Route } from "./+types/products";

export async function loader({ request }: Route.LoaderArgs) {
  const { searchParams } = new URL(request.url);
  const catalog = await CatalogRequests.listProducts(
    searchParams.get("pagina") ?? "1",
  );
  if (catalog.page > catalog.pageCount) throw notFound();
  return catalog;
}

function pagePath(page: number): string {
  return page === 1 ? "/produtos" : `/produtos?pagina=${page}`;
}

const PAGE_LINK = "inline-flex min-h-11 items-center link";

export default function Products({ loaderData }: Route.ComponentProps) {
  const { items, page, pageCount, total } = loaderData;
  return (
    <>
      <PageMeta
        title={page > 1 ? `Produtos, página ${page}` : "Produtos"}
        canonical={pagePath(page)}
        noIndex={total === 0}
      />
      <PageTitle title="Produtos">
        {total > 0 ? (
          <p className="text-muted-foreground label:text-lg">
            {countLabel(total)}
          </p>
        ) : null}
      </PageTitle>
      <div className="px-(--gutter) pt-6 lg:pt-8 label:pt-8 label:lg:pt-11">
        {items.length > 0 ? (
          <ProductGrid items={items} heading="h2" eager={2} />
        ) : (
          <p className="max-w-prose text-lg text-muted-foreground">
            Estamos preparando a loja. Os produtos ainda não estão à venda.
          </p>
        )}
        {pageCount > 1 ? (
          <nav
            aria-label="Páginas"
            className="mt-14 flex items-center justify-between gap-6 border-t pt-5"
          >
            <span className="min-w-20">
              {page > 1 ? (
                <Link to={pagePath(page - 1)} rel="prev" className={PAGE_LINK}>
                  Anterior
                </Link>
              ) : null}
            </span>
            <p className="text-muted-foreground">
              Página {page} de {pageCount}
            </p>
            <span className="min-w-20 text-right">
              {page < pageCount ? (
                <Link to={pagePath(page + 1)} rel="next" className={PAGE_LINK}>
                  Próxima
                </Link>
              ) : null}
            </span>
          </nav>
        ) : null}
      </div>
    </>
  );
}
