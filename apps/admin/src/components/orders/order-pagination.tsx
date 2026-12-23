import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Nas pontas o botão fica, sem ação, para o foco não se perder. */
export function OrderPagination({
  page,
  pageCount,
  onChange,
}: {
  page: number;
  pageCount: number;
  onChange: (page: number) => void;
}) {
  function go(next: number): void {
    if (next >= 1 && next <= pageCount) onChange(next);
  }
  const className = "h-11 bg-card aria-disabled:opacity-50";

  return (
    <nav
      aria-label="Páginas de pedidos"
      className="mt-4 flex flex-wrap items-center justify-between gap-3"
    >
      <Button
        variant="outline"
        className={className}
        aria-disabled={page <= 1}
        onClick={() => go(page - 1)}
      >
        <ChevronLeft aria-hidden />
        Anterior
      </Button>
      <p className="order-first w-full text-center text-sm text-muted-foreground sm:order-none sm:w-auto">
        Página {page} de {pageCount}
      </p>
      <Button
        variant="outline"
        className={className}
        aria-disabled={page >= pageCount}
        onClick={() => go(page + 1)}
      >
        Próxima
        <ChevronRight aria-hidden />
      </Button>
    </nav>
  );
}
