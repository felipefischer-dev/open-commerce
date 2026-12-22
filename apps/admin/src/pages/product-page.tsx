import { ChevronLeft } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LoadError } from "@/components/load-error";
import { ProductForm } from "@/components/products/product-form";
import { Button } from "@/components/ui/button";
import { noticeState } from "@/hooks/use-notice";
import { ApiError } from "@/lib/api";
import { forgetProduct, useProduct } from "@/queries/products.queries";

function ProductLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <>
      <Link
        to="/produtos"
        className="-mt-4 inline-flex min-h-11 items-center gap-1 rounded-sm pr-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft aria-hidden className="size-4" />
        Produtos
      </Link>
      <h1 className="text-2xl font-semibold wrap-anywhere">{title}</h1>
      {children}
    </>
  );
}

export function NewProductPage() {
  return (
    <ProductLayout title="Cadastrar produto">
      <ProductForm product={null} />
    </ProductLayout>
  );
}

export function EditProductPage() {
  const { id = "" } = useParams();
  return <EditProduct key={id} id={id} />;
}

/** Endereço digitado errado (400) e produto excluído (404) dão no mesmo. */
function isNotFound(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 400)
  );
}

function EditProduct({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: product, error, refetch } = useProduct({ variables: id });
  const deleted = useRef(false);

  useEffect(
    () => () => {
      if (deleted.current) forgetProduct(id);
    },
    [id],
  );

  if (product) {
    return (
      <ProductLayout title={product.name}>
        <ProductForm
          product={product}
          onReload={async () => {
            const { data } = await refetch({ throwOnError: true });
            return data ?? product;
          }}
          onDeleted={() => {
            deleted.current = true;
            navigate("/produtos", {
              replace: true,
              state: noticeState(`Produto excluído: ${product.name}.`),
            });
          }}
        />
      </ProductLayout>
    );
  }
  if (isNotFound(error)) {
    return (
      <ProductLayout title="Produto não encontrado">
        <p className="mt-3 text-muted-foreground">
          Ele pode ter sido excluído, ou o endereço está incompleto.
        </p>
        <Button asChild className="mt-6 h-11">
          <Link to="/produtos">Ver todos os produtos</Link>
        </Button>
      </ProductLayout>
    );
  }
  return (
    <ProductLayout title="Produto">
      {error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando o produto…
        </p>
      )}
    </ProductLayout>
  );
}
