import { DeliveryForm } from "@/components/delivery/delivery-form";
import { LoadError } from "@/components/load-error";
import { useDeliverySettings } from "@/queries/delivery-settings.queries";

export function DeliveriesPage() {
  const { data: settings, error, refetch } = useDeliverySettings();

  return (
    <>
      <h1 className="text-2xl font-semibold">Entregas</h1>
      {settings ? (
        <DeliveryForm
          settings={settings}
          onReload={async () => {
            const { data } = await refetch({ throwOnError: true });
            return data ?? settings;
          }}
        />
      ) : error ? (
        <LoadError error={error} onRetry={() => refetch()} />
      ) : (
        <p role="status" className="mt-6 text-muted-foreground">
          Carregando as entregas…
        </p>
      )}
    </>
  );
}
