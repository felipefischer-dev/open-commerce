import { formatCents } from "@open-commerce/shared";
import {
  Link,
  type ShouldRevalidateFunctionArgs,
  useSearchParams,
} from "react-router";
import { Gallery } from "@/components/gallery";
import { OptionPicker } from "@/components/option-picker";
import { PageMeta } from "@/components/page-meta";
import { contactAction } from "@/lib/contact";
import { deadlineLabel, orderMessage, summary } from "@/lib/product-texts";
import { useStore } from "@/lib/store";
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

export default function ProductPage({
  loaderData: product,
}: Route.ComponentProps) {
  const store = useStore();
  const [searchParams] = useSearchParams();
  const variant = selectVariant(product.variants, searchParams.get("variacao"));
  const contact = variant
    ? contactAction(store, product.name, orderMessage(product, variant))
    : null;

  return (
    <div className="page grid gap-x-12 gap-y-6 pt-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:pt-10">
      <PageMeta
        title={product.name}
        description={summary(product.description) || undefined}
        canonical={`/produtos/${product.slug}`}
      />
      <div className="min-w-0">
        <Gallery images={product.images} />
      </div>
      <div className="min-w-0 space-y-6 lg:sticky lg:top-6 lg:self-start">
        <div>
          <h1 className="font-display text-3xl leading-tight font-semibold wrap-anywhere atelier:text-4xl atelier:font-normal market:text-4xl market:font-extrabold">
            {product.name}
          </h1>
          {variant ? (
            <p
              aria-live="polite"
              className="mt-3 text-2xl font-semibold atelier:font-normal market:font-display market:text-3xl market:font-extrabold"
            >
              <span className="market:inline-block market:rounded-sm market:bg-foreground market:px-3 market:py-1 market:text-background">
                {formatCents(variant.priceCents)}
              </span>
            </p>
          ) : null}
        </div>
        {variant ? (
          <>
            <OptionPicker product={product} selected={variant} />
            <p aria-live="polite">
              {variant.available
                ? deadlineLabel(product)
                : product.options.length > 0
                  ? "Esta combinação está indisponível."
                  : "Este produto está esgotado."}
            </p>
          </>
        ) : null}
        {contact ? (
          <div>
            <a
              href={contact.href}
              className="flex min-h-12 w-full items-center justify-center rounded-md border border-primary-border bg-primary px-6 py-3 text-center font-semibold text-primary-foreground hover:bg-primary-hover sm:w-auto sm:min-w-72 sm:max-w-md"
            >
              {variant?.available ? "Pedir" : "Perguntar quando volta"}{" "}
              {contact.channel}
            </a>
            {variant?.available ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Você combina o frete e o pagamento com a loja antes de fechar.
              </p>
            ) : null}
          </div>
        ) : null}
        {store.returnPolicy ? (
          <Link
            to="/trocas"
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            Trocas e devoluções
          </Link>
        ) : null}
        {product.description ? (
          <section className="border-t pt-6">
            <h2 className="font-display text-lg font-semibold atelier:text-2xl atelier:font-normal market:font-extrabold">
              Descrição
            </h2>
            <p className="mt-2 max-w-prose leading-relaxed whitespace-pre-line wrap-anywhere">
              {product.description}
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
