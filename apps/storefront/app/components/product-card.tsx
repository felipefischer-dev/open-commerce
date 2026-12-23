import { Link } from "react-router";
import { Photo } from "@/components/photo";
import { TypeTile } from "@/components/type-tile";
import { availabilityTag, priceLabel } from "@/lib/product-texts";
import type { CatalogItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/** O link do nome cobre o cartão inteiro: um link só, com um nome só. */
export function ProductCard({
  item,
  heading: Heading,
  slotRatio,
  sizes,
  eager,
  photoClassName,
  className,
}: {
  item: CatalogItem;
  heading: "h2" | "h3";
  slotRatio: number;
  sizes: string;
  eager: boolean;
  /** Altura e cantos da foto. */
  photoClassName: string;
  className: string;
}) {
  const tag = availabilityTag(item);
  const link = (
    <Link
      to={`/produtos/${item.slug}`}
      className="decoration-1 underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-(--ring)"
    >
      {item.name}
    </Link>
  );
  return (
    <li className={cn("relative flex min-w-0 flex-col", className)}>
      {item.cover ? (
        <Photo
          image={item.cover}
          alt=""
          slotRatio={slotRatio}
          sizes={sizes}
          eager={eager}
          className={photoClassName}
        />
      ) : (
        <TypeTile className={photoClassName}>
          <Heading className="min-w-0">{link}</Heading>
        </TypeTile>
      )}
      {tag ? (
        <p className="absolute top-3 left-3 rounded-[min(var(--radius),0.25rem)] bg-background px-2 py-1 text-[0.8125rem] leading-tight font-semibold text-foreground">
          {tag}
        </p>
      ) : null}
      <div className="pt-3 showcase:max-md:px-4 label:pt-4">
        {item.cover ? (
          <Heading className="card-name wrap-anywhere">{link}</Heading>
        ) : null}
        {item.summary ? (
          <p className="line-clamp-2 text-[0.9375rem] text-muted-foreground label:text-base">
            {item.summary}
          </p>
        ) : null}
        <p className="mt-1 text-[1.0625rem] font-semibold label:text-[1.3125rem] label:font-bold">
          {priceLabel(item)}
        </p>
      </div>
    </li>
  );
}
