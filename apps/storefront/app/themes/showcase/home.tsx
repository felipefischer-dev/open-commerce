import { Link } from "react-router";
import { FitText } from "@/components/fit-text";
import { Photo } from "@/components/photo";
import { ProductGrid } from "@/components/product-grid";
import { PurchaseFacts } from "@/components/purchase-facts";
import { SpecSheet } from "@/components/spec-sheet";
import { Testimonials } from "@/components/testimonials";
import { TileName, TypeTile } from "@/components/type-tile";
import { openedLast } from "@/lib/home";
import { homeSpecs, priceLabel } from "@/lib/product-texts";
import type { CatalogItem, Store } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  AllProductsLink,
  OpeningAction,
  OpeningText,
  StoryTeaser,
} from "../parts";
import type { HomeProps } from "../types";
import { ShowcaseOpening } from "./opening";

const MAX_ITEMS = 8;

/** Loja de um produto só: ele ganha a largura toda, com a ficha ao lado. */
function Feature({ item }: { item: CatalogItem }) {
  return (
    <section className="mt-(--section) grid gap-1.5 lg:grid-cols-[1fr_1.45fr] lg:px-(--gutter)">
      {item.cover ? (
        <Photo
          image={item.cover}
          alt={item.cover.alt || item.name}
          slots={{
            phone: { ratio: 1, vw: 100 },
            desktop: { ratio: 1.1, vw: 58 },
          }}
          className="aspect-square lg:order-1 lg:aspect-[1.1]"
        />
      ) : (
        <TypeTile className="max-lg:hidden lg:order-1 lg:aspect-[1.1] lg:p-10 lg:[--tile-scale:2]">
          <div aria-hidden>
            <TileName name={item.name} />
          </div>
        </TypeTile>
      )}
      <div className="flex flex-col justify-end px-(--side) pt-7 lg:bg-surface lg:p-10">
        <h2>
          <FitText text={item.name} className="title-section" />
        </h2>
        {item.summary ? (
          <p className="mt-2 text-muted-foreground">{item.summary}</p>
        ) : null}
        <SpecSheet specs={homeSpecs(item)} className="mt-6" />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-2xl font-semibold tracking-tight">
            {priceLabel(item)}
          </p>
          <Link to={`/produtos/${item.slug}`} className="tap link">
            Ver o produto
          </Link>
        </div>
      </div>
    </section>
  );
}

function Story({ store }: { store: Store }) {
  if (!store.about) return null;
  const photo = store.aboutPhoto;
  return (
    <section
      className={cn(
        "mt-16 grid on-brand lg:mt-24",
        photo && "lg:grid-cols-[1fr_1.25fr]",
      )}
    >
      {photo ? (
        <div className="relative h-65 lg:order-1 lg:h-auto lg:min-h-125">
          <Photo
            image={photo}
            alt={store.aboutPhotoAlt}
            slots={{
              phone: { ratio: 1.38, vw: 100 },
              desktop: { ratio: 1.4, vw: 56 },
            }}
            className="absolute inset-0 h-full"
          />
        </div>
      ) : null}
      <div
        className={cn(
          "flex flex-col justify-center gap-5 px-(--gutter) pt-9 pb-11 text-lg lg:py-18",
          photo ? "lg:pr-14" : "lg:grid lg:grid-cols-[1fr_1.45fr] lg:gap-10",
        )}
      >
        <h2 className="title-section">Sobre a loja</h2>
        <StoryTeaser
          store={store}
          className={photo ? undefined : "lg:text-2xl"}
        />
      </div>
    </section>
  );
}

export function ShowcaseHome(props: HomeProps) {
  const { store, view, items, total, testimonials } = props;
  const shown = openedLast(items.slice(0, MAX_ITEMS), [
    view.photo,
    view.second,
  ]);
  return (
    <>
      <ShowcaseOpening
        title={view.title}
        photo={view.photo}
        second={view.second}
        action={<OpeningAction view={view} />}
      >
        <OpeningText {...props} />
      </ShowcaseOpening>
      <PurchaseFacts />
      {view.single ? (
        view.singleOpens ? null : (
          <Feature item={view.single} />
        )
      ) : shown.length > 0 ? (
        <section className="mt-(--section) px-(--gutter)">
          <div className="mb-6 flex items-baseline justify-between gap-6 lg:mb-7">
            <h2 className="title-section">Produtos</h2>
            <AllProductsLink shown={shown.length} total={total} />
          </div>
          <ProductGrid items={shown} heading="h3" />
        </section>
      ) : null}
      <Story store={store} />
      <Testimonials testimonials={testimonials} />
    </>
  );
}
