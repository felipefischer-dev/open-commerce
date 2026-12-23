import { ratioOf } from "@open-commerce/shared";
import { Link } from "react-router";
import { paragraphs } from "@/lib/layout";
import { countLabel, deadlineShort, priceLabel } from "@/lib/product-texts";
import type { Store, StoreImage } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { HomeProps } from "./types";

/**
 * Até o tablet a foto principal ocupa a largura toda: em pé ou quadrada, ela
 * cresce com a tela para mais da metade continuar à vista.
 */
export function growsWithScreen(image: StoreImage): string {
  return ratioOf(image) < 1.3 ? "max-lg:min-h-[79cqw]" : "";
}

/** Intro da loja e, quando for o caso, o único produto ou o aviso de preparo. */
export function OpeningText({ store, view, items }: HomeProps) {
  const { single, singleOpens } = view;
  return (
    <>
      {store.intro ? (
        <p className="max-w-[58ch] wrap-anywhere">{store.intro}</p>
      ) : null}
      {single && singleOpens ? (
        <div>
          <h2 className="title-small text-foreground wrap-anywhere label:text-current">
            {single.name}
          </h2>
          {single.summary ? <p>{single.summary}</p> : null}
          <p className="mt-1.5 text-xl font-semibold text-foreground label:text-current">
            {priceLabel(single)}
          </p>
          <p>{deadlineShort(single)}</p>
        </div>
      ) : null}
      {items.length === 0 ? (
        <p>Estamos preparando a loja. Os produtos ainda não estão à venda.</p>
      ) : null}
    </>
  );
}

export function OpeningAction({ view }: Pick<HomeProps, "view">) {
  if (!view.action) return null;
  return (
    <Link to={view.action.to} className="btn w-full md:w-auto">
      {view.action.label}
    </Link>
  );
}

export function AllProductsLink({
  shown,
  total,
}: {
  shown: number;
  total: number;
}) {
  if (total <= shown) return null;
  return (
    <Link to="/produtos" className="tap shrink-0 link label:font-semibold">
      Ver todos<span className="sr-only"> os {countLabel(total)}</span>
    </Link>
  );
}

/** Primeiro parágrafo da história, com o caminho para o resto. */
export function StoryTeaser({
  store,
  className,
}: {
  store: Store;
  className?: string;
}) {
  const [teaser] = paragraphs(store.about);
  if (!teaser) return null;
  return (
    <div className={cn("flex flex-col items-start gap-5", className)}>
      <p className="line-clamp-8 max-w-[44ch] wrap-anywhere">{teaser}</p>
      <Link to="/sobre" className="tap link">
        Conheça a loja
      </Link>
    </div>
  );
}
