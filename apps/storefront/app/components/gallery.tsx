import { StoreTheme } from "@open-commerce/shared";
import { useSyncExternalStore } from "react";
import { Photo } from "@/components/photo";
import { ratioOf } from "@/lib/layout";
import { useStore } from "@/lib/store";
import type { CatalogImage } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Slide {
  item: string;
  photo: string;
  slotRatio: number;
  /** Largura no computador, em centésimos da tela. */
  vw: number;
}

/** A primeira grande e as outras em pares; sobrou uma, ela fecha a largura. */
function closesRow(index: number, count: number): boolean {
  return index > 0 && index === count - 1 && count % 2 === 0;
}

const SLIDES: Record<
  StoreTheme,
  (image: CatalogImage, index: number, count: number) => Slide
> = {
  [StoreTheme.SHOWCASE]: (_, index, count) => {
    const full = index === 0 || closesRow(index, count);
    return {
      item: full ? "lg:col-span-2" : "",
      photo:
        index === 0
          ? "lg:aspect-square"
          : full
            ? "lg:aspect-4/3"
            : "lg:aspect-4/5",
      slotRatio: index === 0 ? 1 : full ? 1.33 : 0.8,
      vw: full ? 60 : 30,
    };
  },
  // Uma embaixo da outra, cada uma no formato mais próximo do dela.
  [StoreTheme.WORKBENCH]: (image) => {
    const wide = ratioOf(image) >= 1.2;
    return {
      item: "lg:col-span-2",
      photo: wide ? "lg:aspect-3/2" : "lg:aspect-square",
      slotRatio: wide ? 1.5 : 1,
      vw: 60,
    };
  },
  [StoreTheme.LABEL]: (_, index, count) => {
    const full = index === 0 || closesRow(index, count);
    return {
      item: full ? "lg:col-span-2" : "",
      photo:
        index === 0
          ? "rounded-t-[11.25rem] lg:aspect-[0.94] lg:rounded-t-[14rem]"
          : full
            ? "lg:aspect-4/3"
            : "lg:aspect-4/5",
      slotRatio: index === 0 ? 0.94 : full ? 1.33 : 0.8,
      vw: full ? 50 : 25,
    };
  },
};

const WIDE_SCREEN = "(min-width: 64rem)";

function subscribe(notify: () => void): () => void {
  const query = window.matchMedia(WIDE_SCREEN);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

function useWideScreen(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE_SCREEN).matches,
    () => false,
  );
}

/** No celular, uma tira que corre para o lado; no computador, todas à vista. */
export function Gallery({
  images,
  name,
}: {
  images: CatalogImage[];
  /** Nome do produto, para a foto sem descrição. */
  name: string;
}) {
  const { theme } = useStore();
  const alone = images.length === 1;
  const wide = useWideScreen();
  return (
    <ul
      aria-label="Fotos do produto"
      // Onde a tira corre para o lado, as setas do teclado também a movem.
      tabIndex={alone || wide ? undefined : 0}
      className={cn(
        "relative flex snap-x snap-mandatory gap-1.5 overflow-x-auto [scrollbar-width:none] lg:grid lg:grid-cols-2 lg:overflow-visible workbench:lg:gap-6 label:gap-3 label:scroll-px-(--side) label:px-(--side) label:lg:gap-5 label:lg:px-0",
        alone && "lg:sticky lg:top-6",
      )}
    >
      {images.map((image, index) => {
        const slide = SLIDES[theme](image, index, images.length);
        return (
          <li
            key={image.url}
            className={cn(
              "shrink-0 snap-start lg:w-auto",
              alone ? "w-full" : "w-[88%] md:w-[60%]",
              slide.item,
            )}
          >
            <Photo
              image={image}
              alt={image.alt || `${name}, foto ${index + 1}`}
              slots={{
                phone: { ratio: 0.9, vw: alone ? 100 : 88 },
                desktop: { ratio: slide.slotRatio, vw: slide.vw },
              }}
              eager={index === 0}
              className={cn("aspect-9/10", slide.photo)}
            />
          </li>
        );
      })}
    </ul>
  );
}
