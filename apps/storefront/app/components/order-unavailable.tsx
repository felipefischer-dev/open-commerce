import { useLocation } from "react-router";
import { PageTitle } from "@/components/page-title";

/** A API está fora: o pedido existe, só não dá para mostrar. */
export function OrderUnavailable() {
  const { pathname } = useLocation();
  return (
    <>
      <PageTitle title="Não deu para abrir o pedido agora" />
      <div className="px-(--gutter) pt-4 label:pt-8">
        <p className="max-w-prose text-lg text-muted-foreground">
          O seu pedido está guardado: só a página não carregou. Espere um
          instante e tente de novo.
        </p>
        <a href={pathname} className="mt-7 btn">
          Tentar de novo
        </a>
      </div>
    </>
  );
}
