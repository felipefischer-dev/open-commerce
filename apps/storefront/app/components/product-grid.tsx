import { StoreTheme } from "@open-commerce/shared";
import { ProductCard } from "@/components/product-card";
import { gridShape, type PhotoShape, ratioOf, rowSizes } from "@/lib/layout";
import { useStore } from "@/lib/store";
import type { CatalogItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Cell {
  /** Itens na mesma linha, no computador. */
  size: number;
  index: number;
  row: number;
  /** Primeiro de uma lista ímpar: ocupa a linha toda no celular. */
  alone: boolean;
  last: boolean;
  /** Foto tão larga que um quadrado ficaria quase vazio. */
  panorama: boolean;
}

interface CellLayout {
  className: string;
  photoClassName: string;
  slotRatio: number;
}

interface GridLayout {
  max: number;
  list: string;
  cell: (cell: Cell, shape: PhotoShape) => CellLayout;
}

const TWELFTHS: Record<number, string> = {
  1: "md:col-span-8",
  2: "md:col-span-6",
  3: "md:col-span-4",
  4: "md:col-span-3",
};

/** Parede de fotos quase coladas, até a borda no celular. */
const SHOWCASE: GridLayout = {
  max: 4,
  list: "gap-x-1.5 gap-y-7 max-md:-mx-(--side) md:grid-cols-12 md:gap-y-12",
  cell: ({ size, alone, panorama }, shape) => {
    const square = size < 3 || shape === "wide";
    return {
      className: cn(TWELFTHS[size], alone && "max-md:col-span-2"),
      photoClassName: cn(
        alone && panorama && "max-md:aspect-3/2",
        alone || shape === "wide" ? "aspect-square" : "aspect-4/5",
        square ? "md:aspect-square" : "md:aspect-4/5",
      ),
      slotRatio: square ? 1 : 0.8,
    };
  },
};

const WORKBENCH_PHOTO: Record<PhotoShape, [string, number]> = {
  tall: ["aspect-4/5", 0.8],
  square: ["aspect-square", 1],
  wide: ["aspect-3/2", 1.5],
};

/** Poucas peças, com ar em volta, no formato das próprias fotos. */
const WORKBENCH: GridLayout = {
  max: 3,
  list: "gap-x-4 gap-y-9 md:grid-cols-12 md:gap-x-7 md:gap-y-14",
  cell: ({ size, alone }, shape) => {
    const [photoClassName, slotRatio] = WORKBENCH_PHOTO[shape];
    return {
      className: cn(TWELFTHS[size], alone && "max-md:col-span-2"),
      photoClassName,
      slotRatio,
    };
  },
};

/** Linhas desiguais: o maior abre a primeira e fecha a seguinte. */
const LABEL: GridLayout = {
  max: 3,
  list: "gap-x-3 gap-y-8 md:grid-cols-10 md:gap-x-5 md:gap-y-14",
  cell: ({ size, index, row, alone, last }) => {
    const wide = row % 2 === 0 ? index === 0 : index === size - 1;
    const opens = row === 0 && index === 0;
    return {
      className: cn(
        size === 3 && (wide ? "md:col-span-4" : "md:col-span-3"),
        size === 2 && (wide ? "md:col-span-6" : "md:col-span-4"),
        size === 1 && "md:col-span-7",
        alone && "max-md:col-span-2",
      ),
      photoClassName: cn(
        "h-60",
        // Linha de dois é mais larga: cresce junto, para não achatar a foto.
        size === 2 ? "md:h-104 lg:h-136" : "md:h-88 lg:h-[29.375rem]",
        alone && "h-80",
        opens &&
          (alone ? "max-md:rounded-tr-[7rem]" : "max-md:rounded-tr-[4.5rem]"),
        last && !opens && "max-md:rounded-br-[4.5rem]",
        index === 0 && "md:rounded-tr-[8.75rem]",
        index === size - 1 && size > 1 && "md:rounded-br-[8.75rem]",
      ),
      slotRatio:
        size === 1 ? 1.6 : size === 2 && wide ? 1.25 : wide ? 0.97 : 0.8,
    };
  },
};

const LAYOUTS: Record<StoreTheme, GridLayout> = {
  [StoreTheme.SHOWCASE]: SHOWCASE,
  [StoreTheme.WORKBENCH]: WORKBENCH,
  [StoreTheme.LABEL]: LABEL,
};

const SIZES: Record<number, string> = {
  1: "(min-width: 48rem) 60vw, 100vw",
  2: "(min-width: 48rem) 50vw, 50vw",
  3: "(min-width: 48rem) 36vw, 50vw",
  4: "(min-width: 48rem) 25vw, 50vw",
};

/** Quantos produtos cabem em uma linha cheia do tema. */
export function rowMax(theme: StoreTheme): number {
  return LAYOUTS[theme].max;
}

export function ProductGrid({
  items,
  heading,
  eager = 0,
}: {
  items: CatalogItem[];
  heading: "h2" | "h3";
  /** Quantas fotos já aparecem ao abrir a página. */
  eager?: number;
}) {
  const layout = LAYOUTS[useStore().theme];
  const shape = gridShape(items.map((item) => item.cover));
  const cells = rowSizes(items.length, layout.max).flatMap((size, row) =>
    Array.from({ length: size }, (_, index) => ({ size, index, row })),
  );
  return (
    <ul className={cn("grid grid-cols-2", layout.list)}>
      {items.map((item, position) => {
        const cell = cells[position];
        if (!cell) return null;
        const alone = position === 0 && items.length % 2 === 1;
        const panorama = item.cover !== null && ratioOf(item.cover) > 2;
        const last = position === items.length - 1;
        return (
          <ProductCard
            key={item.slug}
            item={item}
            heading={heading}
            eager={position < eager}
            sizes={
              alone
                ? "(min-width: 48rem) 50vw, 100vw"
                : (SIZES[cell.size] ?? "50vw")
            }
            {...layout.cell({ ...cell, alone, last, panorama }, shape)}
          />
        );
      })}
    </ul>
  );
}
