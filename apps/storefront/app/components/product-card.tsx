import { Link } from "react-router";
import { Photo } from "@/components/photo";
import { priceLabel } from "@/lib/product-texts";
import type { CatalogItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * O link do nome cobre o cartão inteiro. `featured` só muda o tema Ateliê, que
 * abre a lista com um produto grande.
 */
export function ProductCard({
  item,
  eager,
  featured,
}: {
  item: CatalogItem;
  eager: boolean;
  featured: boolean;
}) {
  return (
    <li
      className={cn(
        "relative flex min-w-0 flex-col market:rounded-lg market:border-2 market:border-foreground market:p-2",
        featured &&
          "atelier:col-span-full atelier:mb-4 atelier:sm:grid atelier:sm:grid-cols-2 atelier:sm:items-end atelier:sm:gap-10",
      )}
    >
      <Photo
        image={item.cover}
        eager={eager}
        sizes={
          featured
            ? "(min-width: 40rem) 36rem, 100vw"
            : "(min-width: 64rem) 18rem, (min-width: 40rem) 33vw, 50vw"
        }
        className={cn(
          "photo-ratio w-full rounded-lg market:rounded-md",
          item.soldOut && "opacity-60",
        )}
      />
      <div className="flex grow flex-col pt-3 market:px-1 market:pb-1">
        <h2
          className={cn(
            "font-display leading-snug wrap-anywhere atelier:text-xl market:font-bold",
            featured && "atelier:text-3xl atelier:sm:text-5xl",
          )}
        >
          <Link
            to={`/produtos/${item.slug}`}
            className="underline-offset-4 after:absolute after:inset-0 hover:underline"
          >
            {item.name}
          </Link>
        </h2>
        <p
          className={cn(
            "mt-1 font-semibold atelier:font-normal atelier:text-muted-foreground",
            "market:mt-auto market:self-start market:pt-2 market:font-display market:text-lg market:font-extrabold",
            featured && "atelier:text-lg",
          )}
        >
          <span className="market:inline-block market:rounded-sm market:bg-foreground market:px-2 market:py-0.5 market:text-background">
            {priceLabel(item)}
          </span>
        </p>
        {item.soldOut ? (
          <p className="mt-1 text-sm text-muted-foreground">Esgotado</p>
        ) : null}
      </div>
    </li>
  );
}
