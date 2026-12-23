import { Link } from "react-router";
import { FitText } from "@/components/fit-text";
import { Photo } from "@/components/photo";
import { TileName, TypeTile } from "@/components/type-tile";
import type { PhotoSlots } from "@/lib/layout";
import { availabilityTag, priceLabel } from "@/lib/product-texts";
import type { CatalogItem } from "@/lib/types";
import { cn } from "@/lib/utils";

function Tag({ className, children }: { className: string; children: string }) {
  return (
    <p
      className={cn(
        "rounded-[min(var(--radius),0.25rem)] bg-background px-2 py-1 font-sans text-[0.8125rem] leading-tight font-semibold tracking-normal text-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** O link do nome cobre o cartão inteiro: um link só, com um nome só. */
export function ProductCard({
  item,
  heading: Heading,
  slots,
  eager,
  photoClassName,
  className,
}: {
  item: CatalogItem;
  heading: "h2" | "h3";
  slots: PhotoSlots;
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
      {item.cover ? (
        <FitText text={item.name} className="card-name" />
      ) : (
        <TileName name={item.name} />
      )}
    </Link>
  );
  return (
    <li className={cn("relative flex min-w-0 flex-col", className)}>
      {item.cover ? (
        <Photo
          image={item.cover}
          alt=""
          slots={slots}
          eager={eager}
          className={photoClassName}
        />
      ) : (
        <TypeTile
          className={cn(photoClassName, "md:h-auto md:min-h-(--photo-h)")}
        >
          {tag ? <Tag className="self-start">{tag}</Tag> : null}
          <Heading>{link}</Heading>
        </TypeTile>
      )}
      {item.cover && tag ? (
        // O clique passa para o link que cobre o cartão.
        <Tag className="pointer-events-none absolute top-3 left-3">{tag}</Tag>
      ) : null}
      <div className="pt-3 showcase:max-md:px-4 label:pt-4">
        {item.cover ? <Heading>{link}</Heading> : null}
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
