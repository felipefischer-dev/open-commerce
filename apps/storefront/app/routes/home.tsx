import { Link } from "react-router";
import { PageMeta } from "@/components/page-meta";
import { ProductCard } from "@/components/product-card";
import { notFound } from "@/lib/api.server";
import { CatalogRequests } from "@/requests/catalog.requests.server";
import type { Route } from "./+types/home";

export async function loader({ request }: Route.LoaderArgs) {
  const { searchParams } = new URL(request.url);
  const catalog = await CatalogRequests.listProducts(
    searchParams.get("pagina") ?? "1",
  );
  if (catalog.page > catalog.pageCount) throw notFound();
  return catalog;
}

function pagePath(page: number): string {
  return page === 1 ? "/" : `/?pagina=${page}`;
}

const PAGE_LINK =
  "inline-flex min-h-11 items-center font-medium underline underline-offset-4";

export default function Home({ loaderData }: Route.ComponentProps) {
  const { items, page, pageCount } = loaderData;

  if (items.length === 0) {
    return (
      <div className="page max-w-prose py-24">
        <PageMeta
          description="Esta loja ainda está sendo preparada."
          // Sai com o primeiro produto, para o Google não guardar esta página.
          noIndex
        />
        <h1 className="font-display text-3xl font-semibold text-balance">
          Estamos preparando a loja
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Os produtos ainda não estão à venda. Volte em breve.
        </p>
      </div>
    );
  }

  return (
    <div className="page py-8 sm:py-10">
      <PageMeta
        title={page > 1 ? `Produtos, página ${page}` : undefined}
        canonical={pagePath(page)}
      />
      <h1 className="font-display text-2xl font-semibold atelier:sr-only market:text-5xl market:font-extrabold">
        Produtos
      </h1>
      <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6 atelier:mt-0 atelier:gap-y-12 atelier:lg:grid-cols-3 atelier:lg:gap-x-10 market:gap-3 market:lg:gap-4">
        {items.map((item, index) => (
          <ProductCard
            key={item.slug}
            item={item}
            eager={index < 2}
            featured={index === 0 && page === 1}
          />
        ))}
      </ul>
      {pageCount > 1 ? (
        <nav
          aria-label="Páginas"
          className="mt-12 flex items-center justify-center gap-6"
        >
          {page > 1 ? (
            <Link to={pagePath(page - 1)} rel="prev" className={PAGE_LINK}>
              Anterior
            </Link>
          ) : null}
          <p className="text-muted-foreground">
            Página {page} de {pageCount}
          </p>
          {page < pageCount ? (
            <Link to={pagePath(page + 1)} rel="next" className={PAGE_LINK}>
              Próxima
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
