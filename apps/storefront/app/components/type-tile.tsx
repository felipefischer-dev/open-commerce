import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Produto sem foto: o nome ocupa o lugar dela. Onde o nome já vem logo abaixo,
 * quem usa esconde a peça no celular, para não repetir.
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
        "flex items-end bg-surface p-4 text-[1.375rem] display lg:p-6 lg:text-[1.75rem] label:text-[2.25rem] label:lg:text-[3.25rem]",
        className,
      )}
    >
      {children}
    </div>
  );
}
