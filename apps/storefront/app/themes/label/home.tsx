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
  growsWithScreen,
  OpeningAction,
  OpeningText,
  StoryTeaser,
} from "../parts";
import type { HomeProps } from "../types";
import { LabelOpening } from "./opening";

const MAX_ITEMS = 6;

/** Loja de um produto só: foto e nome do tamanho da abertura. */
function Feature({ item }: { item: CatalogItem }) {
  return (
    <section className="mt-(--section) grid gap-x-11 gap-y-6 px-(--gutter) lg:grid-cols-[1.25fr_1fr]">
      {item.cover ? (
        <Photo
          image={item.cover}
          alt={item.cover.alt || item.name}
          slots={{
            phone: { ratio: 0.9, vw: 100 },
            desktop: { ratio: 0.85, vw: 55 },
          }}
          className={cn(
            "h-90 rounded-tr-[8.75rem] md:h-120 lg:h-150 lg:rounded-tr-[12.5rem]",
            growsWithScreen(item.cover),
          )}
        />
      ) : (
        <TypeTile className="max-lg:hidden lg:min-h-130 lg:rounded-tr-[12.5rem]">
          <div aria-hidden>
            <TileName name={item.name} />
          </div>
        </TypeTile>
      )}
      <div className="flex min-w-0 flex-col justify-end">
        <h2>
          <FitText text={item.name} className="title-section" />
        </h2>
        {item.summary ? (
          <p className="mt-3 text-lg text-muted-foreground">{item.summary}</p>
        ) : null}
        <p className="mt-3 text-[1.75rem] font-bold">{priceLabel(item)}</p>
        <SpecSheet specs={homeSpecs(item)} className="mt-6 text-base" />
        <p className="mt-6">
          <Link
            to={`/produtos/${item.slug}`}
            className="tap link font-semibold"
          >
            Ver o produto
          </Link>
        </p>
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
        "mt-16 grid on-ink lg:mt-26",
        photo && "lg:grid-cols-[1.2fr_1fr]",
      )}
    >
      {photo ? (
        <div className="relative h-72.5 md:h-110 lg:h-auto lg:min-h-140">
          <Photo
            image={photo}
            alt={store.aboutPhotoAlt}
            slots={{
              phone: { ratio: 1.24, vw: 100 },
              desktop: { ratio: 1.25, vw: 55 },
            }}
            className="absolute inset-0 h-full"
          />
        </div>
      ) : null}
      <div
        className={cn(
          "flex min-w-0 flex-col justify-between gap-6 px-(--gutter) pt-8 pb-10 text-lg lg:py-13 lg:text-[1.1875rem]",
          photo && "lg:pl-13",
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

export function LabelHome(props: HomeProps) {
  const { store, view, items, total, testimonials } = props;
  const shown = openedLast(items.slice(0, MAX_ITEMS), [view.photo]);
  return (
    <>
      <LabelOpening
        title={view.title}
        photo={view.photo}
        action={view.action ? <OpeningAction view={view} /> : null}
      >
        <OpeningText {...props} />
      </LabelOpening>
      {view.single ? (
        view.singleOpens ? null : (
          <Feature item={view.single} />
        )
      ) : shown.length > 0 ? (
        <section className="mt-(--section) px-(--gutter)">
          <div className="mb-7 flex items-baseline justify-between gap-6 lg:mb-8">
            <h2 className="title-section">Produtos</h2>
            <AllProductsLink shown={shown.length} total={total} />
          </div>
          <ProductGrid items={shown} heading="h3" />
        </section>
      ) : null}
      <Story store={store} />
      <Testimonials testimonials={testimonials} />
      <PurchaseFacts />
    </>
  );
}
