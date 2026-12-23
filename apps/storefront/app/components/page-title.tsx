import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Título das páginas de texto e lista. No Rótulo, sobre a cor da marca. */
export function PageTitle({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-(--gutter) pt-10 lg:pt-14 workbench:pt-6 workbench:lg:pt-10 label:on-brand label:pt-4 label:pb-7 label:lg:pt-6 label:lg:pb-10",
        className,
      )}
    >
      <h1 className="min-w-0 title-page">{title}</h1>
      {children}
    </div>
  );
}
