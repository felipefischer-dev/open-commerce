import { Link } from "react-router";
import { Photo } from "@/components/photo";
import { ProductGrid } from "@/components/product-grid";
import { PurchaseFacts } from "@/components/purchase-facts";
import { SpecSheet } from "@/components/spec-sheet";
import { TypeTile } from "@/components/type-tile";
import { openedLast } from "@/lib/home";
import { ratioOf } from "@/lib/layout";
import { deadlineShort, priceLabel } from "@/lib/product-texts";
import type { CatalogItem, Store } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  AllProductsLink,
  OpeningAction,
  OpeningText,
  StoryTeaser,
} from "../parts";
import type { HomeProps } from "../types";
import { WorkbenchOpening } from "./opening";

const BANDS = 2;
const MAX_GRID = 6;

/** Uma peça por faixa, com a ficha ao lado da foto. */
function Band({ item, flipped }: { item: CatalogItem; flipped: boolean }) {
  const upright = item.cover !== null && ratioOf(item.cover) < 1.1;
  const photoClassName = upright
    ? "aspect-square lg:aspect-auto lg:h-[max(41.25rem,40cqw)]"
    : "h-67 md:h-110 lg:h-[max(35rem,37cqw)]";
  return (
    <article
      className={cn(
        "relative mt-16 grid items-end lg:mt-26",
        upright
          ? flipped
            ? "lg:grid-cols-[1fr_1.25fr]"
            : "lg:grid-cols-[1.25fr_1fr]"
          : flipped
            ? "lg:grid-cols-[1fr_1.7fr]"
            : "lg:grid-cols-[1.7fr_1fr]",
      )}
    >
      {item.cover ? (
        <Photo
          image={item.cover}
          alt=""
          slotRatio={upright ? 1.05 : 1.44}
          sizes="(min-width: 64rem) 63vw, 100vw"
          className={cn(photoClassName, flipped && "lg:order-1")}
        />
      ) : (
        <TypeTile
          className={cn(
            photoClassName,
            "max-lg:hidden",
            flipped && "lg:order-1",
          )}
        >
          <span aria-hidden>{item.name}</span>
        </TypeTile>
      )}
      <div
        className={cn(
          "min-w-0 px-(--gutter) pt-5 lg:pt-0",
          flipped ? "lg:pr-12" : "lg:pl-12",
        )}
      >
        <h2 className="title-section wrap-anywhere">
          <Link
            to={`/produtos/${item.slug}`}
            className="decoration-1 underline-offset-[6px] after:absolute after:inset-0 hover:underline"
          >
            {item.name}
          </Link>
        </h2>
        {item.summary ? (
          <p className="mt-2 text-muted-foreground">{item.summary}</p>
        ) : null}
        <SpecSheet
          specs={[...item.specs, { name: "Prazo", value: deadlineShort(item) }]}
          className="mt-5"
        />
        <div className="mt-5 flex items-baseline justify-between gap-4">
          <p className="text-[1.4375rem] font-semibold">{priceLabel(item)}</p>
          {/* O nome já é o link da faixa inteira. */}
          <span aria-hidden className="shrink-0 link">
            Ver o produto
          </span>
        </div>
      </div>
    </article>
  );
}

function Story({ store }: { store: Store }) {
  if (!store.about) return null;
  const photo = store.aboutPhoto;
  return (
    <section
      className={cn(
        "mt-(--section) grid bg-surface",
        photo && "lg:grid-cols-[1fr_1.15fr]",
      )}
    >
      {photo ? (
        <div className="relative h-67 md:h-110 lg:order-1 lg:h-auto lg:min-h-130">
          <Photo
            image={photo}
            alt={store.aboutPhotoAlt}
            slotRatio={1.25}
            sizes="(min-width: 64rem) 54vw, 100vw"
            className="absolute inset-0 h-full"
          />
        </div>
      ) : null}
      <div
        className={cn(
          "flex flex-col justify-center gap-4 px-(--gutter) pt-9 pb-11 lg:gap-6 lg:py-20",
          photo ? "lg:pr-16" : "lg:grid lg:grid-cols-[1fr_1.7fr] lg:gap-12",
        )}
      >
        <h2 className="title-section">Sobre a loja</h2>
        <StoryTeaser store={store} className="lg:text-[1.1875rem]" />
      </div>
    </section>
  );
}

export function WorkbenchHome(props: HomeProps) {
  const { store, view, total } = props;
  const items = openedLast(props.items, [view.photo]);
  // Três peças viram três faixas: uma sozinha na grade pareceria resto.
  const bandCount = items.length === BANDS + 1 ? BANDS + 1 : BANDS;
  const bands = view.singleOpens ? [] : items.slice(0, bandCount);
  const grid = items.slice(bandCount, bandCount + MAX_GRID);
  const shown = bands.length + grid.length;
  return (
    <>
      <WorkbenchOpening
        title={view.title}
        photo={view.photo}
        action={<OpeningAction view={view} />}
      >
        <OpeningText {...props} />
      </WorkbenchOpening>
      {bands.map((item, index) => (
        <Band key={item.slug} item={item} flipped={index % 2 === 1} />
      ))}
      {grid.length > 0 ? (
        <section className="mt-(--section) px-(--gutter)">
          <h2 className="sr-only">Mais produtos</h2>
          <ProductGrid items={grid} heading="h3" />
          {total > shown ? (
            <p className="mt-10 lg:mt-12">
              <AllProductsLink shown={shown} total={total} />
            </p>
          ) : null}
        </section>
      ) : null}
      <Story store={store} />
      <PurchaseFacts />
    </>
  );
}
