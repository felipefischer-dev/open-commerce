import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function HomePage() {
  return (
    <section className="max-w-prose">
      <h1 className="text-2xl font-semibold">Sua loja está instalada</h1>
      <p className="mt-3 text-muted-foreground">
        Comece pelos produtos: nome, preço, fotos, cores, tamanhos e estoque.
      </p>
      <Button asChild className="mt-6 h-11">
        <Link to="/produtos">Ir para Produtos</Link>
      </Button>
      <p className="mt-8 text-muted-foreground">
        Ainda usa a senha inicial?{" "}
        <Link
          to="/conta"
          className="inline-flex min-h-11 items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Troque em Conta
        </Link>
      </p>
    </section>
  );
}
