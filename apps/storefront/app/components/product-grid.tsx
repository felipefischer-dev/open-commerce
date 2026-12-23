import { ratioOf, StoreTheme } from "@open-commerce/shared";
import { ProductCard } from "@/components/product-card";
import { gridShape, type PhotoShape, rowSizes } from "@/lib/layout";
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
  /** Largura dividida pela altura, no celular e no computador. */
  ratios: [phone: number, desktop: number];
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
      ratios: [
        alone && panorama ? 1.5 : alone || shape === "wide" ? 1 : 0.8,
        square ? 1 : 0.8,
      ],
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
    const [photoClassName, ratio] = WORKBENCH_PHOTO[shape];
    return {
      className: cn(TWELFTHS[size], alone && "max-md:col-span-2"),
      photoClassName,
      ratios: [ratio, ratio],
    };
  },
};

/** Linhas desiguais: o maior abre a primeira e fecha a seguinte. */
const LABEL: GridLayout = {
  max: 3,
  list: "gap-x-3 gap-y-8 md:grid-cols-10 md:gap-x-5 md:gap-y-14",
  cell: ({ size, index, row, alone, last }, shape) => {
    // Uma foto em pé sozinha não ganha o espaço largo: ficaria em bandeja.
    const wide =
      size === 1 ? shape !== "tall" : index === (row % 2 === 0 ? 0 : size - 1);
    const opens = row === 0 && index === 0;
    return {
      className: cn(
        size === 3 && (wide ? "md:col-span-4" : "md:col-span-3"),
        size === 2 && (wide ? "md:col-span-6" : "md:col-span-4"),
        size === 1 && (wide ? "md:col-span-7" : "md:col-span-4"),
        alone && "max-md:col-span-2",
      ),
      photoClassName: cn(
        alone ? "aspect-square" : "aspect-4/5",
        // A linha toda tem a mesma altura, na proporção da página: a mais
        // estreita ainda mostra mais da metade de uma foto 3:2.
        "md:aspect-auto md:h-(--photo-h)",
        size === 3
          ? "[--photo-h:min(33cqw,28.125rem)]"
          : "[--photo-h:min(42.5cqw,34rem)]",
        opens &&
          (alone ? "max-md:rounded-tr-[7rem]" : "max-md:rounded-tr-[4.5rem]"),
        // Sem foto, o nome sobe para fugir do canto redondo.
        last && !opens && "max-md:justify-start max-md:rounded-br-[4.5rem]",
        index === 0 && "md:rounded-tr-[8.75rem]",
        index === size - 1 &&
          size > 1 &&
          "md:justify-start md:rounded-br-[8.75rem]",
      ),
      ratios: [
        alone ? 1 : 0.8,
        size === 3
          ? wide
            ? 1.08
            : 0.79
          : wide
            ? size === 1
              ? 1.5
              : 1.25
            : 0.83,
      ],
    };
  },
};

const LAYOUTS: Record<StoreTheme, GridLayout> = {
  [StoreTheme.SHOWCASE]: SHOWCASE,
  [StoreTheme.WORKBENCH]: WORKBENCH,
  [StoreTheme.LABEL]: LABEL,
};

/** Largura de cada item no computador, em centésimos da tela. */
const DESKTOP_VW: Record<number, number> = { 1: 60, 2: 50, 3: 36, 4: 25 };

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
        const {
          className,
          photoClassName,
          ratios: [phone, desktop],
        } = layout.cell({ ...cell, alone, last, panorama }, shape);
        return (
          <ProductCard
            key={item.slug}
            item={item}
            heading={heading}
            eager={position < eager}
            className={className}
            photoClassName={photoClassName}
            slots={{
              phone: { ratio: phone, vw: alone ? 100 : 50 },
              desktop: { ratio: desktop, vw: DESKTOP_VW[cell.size] ?? 50 },
              from: 48,
            }}
          />
        );
      })}
    </ul>
  );
}
