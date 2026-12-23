import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";

/** Tela de um item, com o caminho de volta para a lista. */
export function SubPage({
  backTo,
  backLabel,
  title,
  children,
}: {
  backTo: string;
  backLabel: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <Link
        to={backTo}
        className="-mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm pr-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft aria-hidden className="size-4" />
        {backLabel}
      </Link>
      <h1 className="text-2xl font-semibold wrap-anywhere">{title}</h1>
      {children}
    </>
  );
}
