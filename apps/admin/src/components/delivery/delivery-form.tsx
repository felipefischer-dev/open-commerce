import { type FormEvent, useId, useRef, useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { ArrangedSection } from "@/components/delivery/arranged-section";
import { CarrierSection } from "@/components/delivery/carrier-section";
import { CourierSection } from "@/components/delivery/courier-section";
import { PickupSection } from "@/components/delivery/pickup-section";
import { PlaceSection } from "@/components/delivery/place-section";
import { SaveBar } from "@/components/save-bar";
import { useDeliveryForm } from "@/hooks/use-delivery-form";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { useSaveFocus } from "@/hooks/use-save-focus";
import { ApiError, messageFrom } from "@/lib/api";
import { hasNoDelivery, toPayload } from "@/lib/delivery-form";
import type { DeliverySettings } from "@/lib/types";
import { useSaveDeliverySettings } from "@/queries/delivery-settings.queries";
import { useIntegrations } from "@/queries/integrations.queries";
import { useStore } from "@/queries/store.queries";

export function DeliveryForm({
  settings,
  onReload,
}: {
  settings: DeliverySettings;
  /** Lê as entregas de novo; falha se a API falhar. */
  onReload: () => Promise<DeliverySettings>;
}) {
  const formId = useId();
  const form = useDeliveryForm(settings);
  const { data: store } = useStore();
  const missingWhatsapp = store?.whatsapp === "";
  const { data, isError } = useIntegrations();
  const integrations = isError ? undefined : data;
  const guard = useLeaveGuard({
    edits: form.dirty,
    descriptions: false,
    uploading: false,
  });
  const save = useSaveDeliverySettings();
  const { saveButton, rememberFocus } = useSaveFocus(save.isPending);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reloading, setReloading] = useState<Confirmation | null>(null);
  // Uma trava síncrona: dois cliques seguidos chegam antes de `isPending`.
  const saving = useRef(false);
  // Quem explica a sessão vencida é o diálogo; depois dele, basta salvar.
  const isSessionError = error instanceof ApiError && error.status === 401;
  const isStale = error instanceof ApiError && error.status === 409;

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (saving.current) return;
    setNotice(null);
    setError(null);
    if (!form.submit()) return;

    saving.current = true;
    rememberFocus();
    save.mutate(toPayload(form.state, form.revision), {
      onSuccess: (saved) => {
        form.reset(saved);
        setNotice("Alterações salvas. A loja já usa as entregas novas.");
      },
      onError: setError,
      onSettled: () => {
        saving.current = false;
      },
    });
  }

  function askReload(): void {
    setReloading({
      title: "Recarregar as entregas?",
      description:
        "A versão atual aparece no lugar, e as alterações que você não salvou são perdidas.",
      confirmLabel: "Recarregar dados",
      destructive: true,
      onConfirm: async () => {
        try {
          form.reset(await onReload());
          setError(null);
          setNotice("Dados recarregados.");
        } catch (cause) {
          setError(cause);
        }
      },
    });
  }

  return (
    <>
      <form id={formId} noValidate onSubmit={submit} className="mt-6">
        <fieldset disabled={save.isPending} className="contents">
          {hasNoDelivery(form.state, missingWhatsapp, integrations?.freight) ? (
            <p className="mb-6 rounded-md border border-input bg-card p-4 text-sm">
              Nenhuma forma de entrega aparece para quem compra. Sem pelo menos
              uma, ninguém consegue fechar um pedido pelo site.
            </p>
          ) : null}
          <PickupSection form={form} />
          <PlaceSection form={form} />
          <CourierSection form={form} />
          <ArrangedSection form={form} missingWhatsapp={missingWhatsapp} />
          <CarrierSection form={form} integrations={integrations} />
        </fieldset>
      </form>
      <SaveBar
        formId={formId}
        label="Salvar alterações"
        pendingLabel="Salvando…"
        isPending={save.isPending}
        isDirty={form.dirty}
        notice={notice}
        error={error === null || isSessionError ? null : messageFrom(error)}
        onReload={isStale ? askReload : null}
        reloadLabel="Recarregar dados"
        buttonRef={saveButton}
      />
      <ConfirmDialog
        confirmation={reloading}
        onClose={() => setReloading(null)}
      />
      <ConfirmDialog
        confirmation={guard.confirmation}
        onClose={(confirmed) => {
          if (!confirmed) guard.stay();
        }}
      />
    </>
  );
}
