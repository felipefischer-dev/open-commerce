import { Link } from "react-router";
import { Button } from "@/components/ui/button";

export function HomePage() {
  return (
    <section className="max-w-prose">
      <h1 className="text-2xl font-semibold">Sua loja está instalada</h1>
      <p className="mt-3 text-muted-foreground">
        Cadastre os produtos e escolha a aparência da loja: nome, tema, cores e
        contato.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild className="h-11">
          <Link to="/produtos">Ir para Produtos</Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link to="/loja">Personalizar a loja</Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link to="/pedidos">Ver pedidos</Link>
        </Button>
        <Button asChild variant="outline" className="h-11">
          <Link to="/entregas">Configurar entregas</Link>
        </Button>
      </div>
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
