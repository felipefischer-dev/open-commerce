import { formatCents } from "@open-commerce/shared";
import {
  Link,
  type ShouldRevalidateFunctionArgs,
  useSearchParams,
} from "react-router";
import { AddToCart } from "@/components/add-to-cart";
import { ProductDelivery } from "@/components/delivery-estimate";
import { FitText } from "@/components/fit-text";
import { Gallery } from "@/components/gallery";
import { OptionPicker } from "@/components/option-picker";
import { PageMeta } from "@/components/page-meta";
import { ProductGrid, rowMax } from "@/components/product-grid";
import { PurchaseBlock } from "@/components/purchase-block";
import { SpecSheet } from "@/components/spec-sheet";
import { TileName, TypeTile } from "@/components/type-tile";
import { contactAction } from "@/lib/contact";
import {
  deadlineLabel,
  orderMessage,
  questionMessage,
  summary,
} from "@/lib/product-texts";
import { useCheckoutEnabled, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { selectVariant } from "@/lib/variants";
import { CatalogRequests } from "@/requests/catalog.requests.server";
import type { Route } from "./+types/product";

export async function loader({ params }: Route.LoaderArgs) {
  return CatalogRequests.readProduct(params.slug);
}

/** Trocar de variação muda só o endereço: o produto já está na tela. */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate;
}

/** Com mais fotos que isso, a coluna do pedido acompanha a rolagem. */
const LONG_GALLERY = 3;

export default function ProductPage({
  loaderData: product,
}: Route.ComponentProps) {
  const store = useStore();
  const [searchParams] = useSearchParams();
  const variant = selectVariant(product.variants, searchParams.get("variacao"));
  const inCart = useCheckoutEnabled() && variant?.available === true;
  const message = inCart ? questionMessage : orderMessage;
  const contact = variant
    ? contactAction(store, product.name, message(product, variant))
    : null;
  const related = product.related.slice(0, rowMax(store.theme));

  return (
    <>
      <PageMeta
        title={product.name}
        description={
          product.summary || summary(product.description) || undefined
        }
        canonical={`/produtos/${product.slug}`}
      />
      <div className="grid gap-x-13 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:pr-(--gutter) showcase:lg:pl-(--gutter) workbench:lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] label:lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0 label:pb-6 label:on-brand label:lg:pr-11 label:lg:pb-11 label:lg:pl-(--gutter)">
          <nav
            aria-label="Você está em"
            className="px-(--gutter) py-3 text-sm text-muted-foreground lg:py-4.5 showcase:lg:px-0 workbench:lg:pt-0 label:lg:px-0 label:lg:pt-1"
          >
            <ol className="flex min-w-0 gap-x-1.5">
              <li>
                <Link
                  to="/produtos"
                  className="tap underline-offset-4 hover:underline"
                >
                  Produtos
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li aria-current="page" className="truncate">
                {product.name}
              </li>
            </ol>
          </nav>
          {product.images.length > 0 ? (
            <Gallery images={product.images} name={product.name} />
          ) : (
            <TypeTile className="aspect-3/2 max-lg:hidden label:aspect-square label:rounded-t-[14rem] label:bg-background label:text-foreground lg:[--tile-scale:1.75]">
              <div aria-hidden>
                <TileName name={product.name} />
              </div>
            </TypeTile>
          )}
        </div>
        <div
          className={cn(
            "min-w-0 px-(--gutter) pt-6 lg:px-0 lg:pt-14 workbench:lg:pt-10 label:lg:pt-9",
            // Gruda pelo fim: assim cabe em qualquer altura de tela.
            product.images.length > LONG_GALLERY &&
              "lg:sticky lg:bottom-0 lg:min-h-dvh lg:self-end",
          )}
        >
          <h1>
            <FitText text={product.name} className="title-product" />
          </h1>
          {product.summary ? (
            <p className="mt-1.5 text-muted-foreground label:mt-2.5 label:text-lg">
              {product.summary}
            </p>
          ) : null}
          {variant ? (
            <>
              <p
                aria-live="polite"
                className="mt-4 text-[1.5625rem] font-semibold tracking-[-0.02em] lg:text-[1.75rem] label:font-bold"
              >
                {formatCents(variant.priceCents)}
              </p>
              <OptionPicker product={product} selected={variant} />
              <p
                aria-live="polite"
                className="mt-6 flex items-baseline gap-2.5"
              >
                <span
                  aria-hidden
                  className={cn(
                    "size-2.25 shrink-0 rounded-full",
                    variant.available
                      ? "bg-success"
                      : "border-2 border-muted-foreground",
                  )}
                />
                {variant.available
                  ? deadlineLabel(product)
                  : product.options.length > 0
                    ? "Esta combinação está indisponível."
                    : "Este produto está esgotado."}
              </p>
            </>
          ) : null}
          {inCart ? (
            <>
              {/* A chave apaga a entrega calculada para o produto anterior. */}
              <ProductDelivery
                key={product.slug}
                slug={product.slug}
                variantId={variant.id}
                message={questionMessage(product, variant)}
              />
              {/* A chave apaga o aviso da variação anterior. */}
              <AddToCart
                key={variant.id}
                slug={product.slug}
                variantId={variant.id}
              />
            </>
          ) : null}
          {contact && inCart ? (
            <p className="mt-2 text-center">
              <a
                href={contact.href}
                className="inline-flex min-h-11 items-center link"
              >
                Tirar dúvida {contact.channel}
              </a>
            </p>
          ) : null}
          {contact && !inCart ? (
            <a
              href={contact.href}
              className="mt-4.5 btn min-h-14 w-full text-[1.0625rem]"
            >
              {variant?.available ? "Pedir" : "Perguntar quando volta"}{" "}
              {contact.channel}
            </a>
          ) : null}
          <PurchaseBlock />
          {product.description ? (
            <section className="mt-9">
              <h2 className="title-small">Descrição</h2>
              <p className="mt-2.5 max-w-prose whitespace-pre-line wrap-anywhere">
                {product.description}
              </p>
            </section>
          ) : null}
          {product.specs.length > 0 ? (
            <section className="mt-9">
              <h2 className="title-small">Ficha</h2>
              <SpecSheet specs={product.specs} className="mt-3" />
            </section>
          ) : null}
        </div>
      </div>
      {related.length > 0 ? (
        <section className="mt-14 px-(--gutter) lg:mt-22">
          <h2 className="mb-6 title-section">Outros produtos da loja</h2>
          <ProductGrid items={related} heading="h3" />
        </section>
      ) : null}
    </>
  );
}
