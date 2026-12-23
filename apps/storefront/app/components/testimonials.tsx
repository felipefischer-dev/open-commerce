import { StoreTheme } from "@open-commerce/shared";
import { useId } from "react";
import { TestimonialCard } from "@/components/testimonial-card";
import { rowSizes } from "@/lib/layout";
import { useStore } from "@/lib/store";
import type { Testimonial } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Cell {
  /** Quantos na mesma linha, no computador. */
  size: number;
  index: number;
  row: number;
}

interface SectionLayout {
  section: string;
  header: string;
  list: string;
  /** Largura de cada um no computador. */
  cell: (cell: Cell) => string;
}

const ROW_MAX = 3;

const SHOWCASE_SPANS: Record<number, string> = {
  1: "lg:col-span-12",
  2: "lg:col-span-6",
  3: "lg:col-span-4",
};

const LAYOUTS: Record<StoreTheme, SectionLayout> = {
  // Painéis quase colados, até a borda no celular, como a parede de fotos.
  [StoreTheme.SHOWCASE]: {
    section: "mt-(--section) px-(--gutter)",
    header: "mb-6 lg:mb-7",
    list: "gap-1.5 max-md:-mx-(--side) md:grid-cols-12",
    cell: ({ size }) => cn("md:col-span-6", SHOWCASE_SPANS[size]),
  },
  // Uma linha para cada, com fios: texto curto ou longo não deixa buraco.
  [StoreTheme.WORKBENCH]: {
    section: "mt-(--section) px-(--gutter)",
    header:
      "mb-7 lg:mb-10 lg:grid lg:grid-cols-[1fr_1.7fr] lg:items-baseline lg:gap-12",
    list: "",
    cell: () => "",
  },
  // Colunas desiguais, como a grade de produtos: a larga troca de lado.
  [StoreTheme.LABEL]: {
    section:
      "mt-(--section) rounded-tr-[8.75rem] bg-surface px-(--gutter) pt-12 pb-14 lg:rounded-tr-[12.5rem] lg:pt-18 lg:pb-20",
    header: "mb-9 lg:mb-12",
    list: "gap-x-11 gap-y-11 md:grid-cols-10 lg:gap-y-16",
    cell: ({ size, index, row }) => {
      const wide = index === (row % 2 === 0 ? 0 : size - 1);
      return cn(
        "md:col-span-5",
        size === 3 && (wide ? "lg:col-span-4" : "lg:col-span-3"),
        size === 2 && (wide ? "lg:col-span-6" : "lg:col-span-4"),
        size === 1 && "lg:col-span-10",
      );
    },
  },
};

/** Vazia, some por inteiro: sem título e sem espaço. */
export function Testimonials({
  testimonials,
}: {
  testimonials: Testimonial[];
}) {
  const id = useId();
  const layout = LAYOUTS[useStore().theme];
  if (testimonials.length === 0) return null;
  const cells = rowSizes(testimonials.length, ROW_MAX).flatMap((size, row) =>
    Array.from({ length: size }, (_, index) =>
      layout.cell({ size, index, row }),
    ),
  );
  const odd = testimonials.length % 2 === 1;
  return (
    <section aria-labelledby={id} className={layout.section}>
      <div className={layout.header}>
        <h2 id={id} className="title-section">
          Depoimentos de clientes
        </h2>
        <p className="mt-2 text-muted-foreground label:text-lg workbench:lg:mt-0">
          Mensagens que recebemos, escolhidas pela loja.
        </p>
      </div>
      <ul className={cn("grid", layout.list)}>
        {testimonials.map((testimonial, position) => (
          <TestimonialCard
            key={testimonial.id}
            testimonial={testimonial}
            single={testimonials.length === 1}
            className={cn(
              cells[position],
              // Em duas colunas, no tablet, o ímpar abre a lista sozinho.
              odd && position === 0 && "md:max-lg:col-span-full",
            )}
          />
        ))}
      </ul>
    </section>
  );
}
