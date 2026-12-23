import { LoadError } from "@/components/load-error";
import { StoreForm } from "@/components/store/store-form";
import { reloadStore, useStore } from "@/queries/store.queries";

export function StorePage() {
  const { data: store, error, refetch } = useStore();

  return (
    <>
      <h1 className="text-2xl font-semibold">Loja</h1>
      {store ? (
        <StoreForm store={store} onReload={reloadStore} />
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando os dados da loja…
        </p>
      )}
    </>
  );
}
