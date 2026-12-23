import { type HeadlineStep, headlineSize } from "@open-commerce/shared";
import type { ReactNode } from "react";
import { FitText } from "@/components/fit-text";
import { cn } from "@/lib/utils";

const SIZES: Record<HeadlineStep, string> = {
  0: "[--tile:1.375rem] lg:[--tile:1.75rem] label:[--tile:2.25rem] label:lg:[--tile:3.25rem]",
  1: "[--tile:1.375rem] lg:[--tile:1.625rem] label:[--tile:2rem] label:lg:[--tile:2.75rem]",
  2: "[--tile:1.25rem] lg:[--tile:1.5rem] label:[--tile:1.75rem] label:lg:[--tile:2.25rem]",
  3: "[--tile:1.125rem] lg:[--tile:1.25rem] label:[--tile:1.5rem] label:lg:[--tile:1.875rem]",
};

export function TileName({ name }: { name: string }) {
  return (
    <FitText
      text={name}
      className={cn(
        "sized [--size-min:0.9375rem] [--size:calc(var(--tile)*var(--tile-scale,1))] label:[--size-min:1.25rem]",
        SIZES[headlineSize(name)],
      )}
    />
  );
}

/**
 * Produto sem foto: o nome ocupa o lugar dela, e o espaço cresce com ele. Onde o
 * nome já vem logo abaixo, quem usa esconde a peça no celular.
 */
export function TypeTile({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-end gap-3 bg-surface p-3 display min-[22rem]:p-4 lg:p-6",
        className,
      )}
    >
      {children}
    </div>
  );
}
