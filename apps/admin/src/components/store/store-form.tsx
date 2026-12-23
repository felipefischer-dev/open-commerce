import { STORE_NAME_MAX_LENGTH } from "@open-commerce/shared";
import { type FormEvent, useId, useRef, useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { SaveBar } from "@/components/save-bar";
import { AppearanceSection } from "@/components/store/appearance-section";
import { SellerSection } from "@/components/store/seller-section";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { useSaveFocus } from "@/hooks/use-save-focus";
import { useStoreForm } from "@/hooks/use-store-form";
import { ApiError, messageFrom } from "@/lib/api";
import { toPayload } from "@/lib/store-form";
import type { Store } from "@/lib/types";
import { useSaveStore } from "@/queries/store.queries";

export function StoreForm({
  store,
  onReload,
}: {
  store: Store;
  /** Lê a loja de novo; falha se a API falhar. */
  onReload: () => Promise<Store>;
}) {
  const formId = useId();
  const form = useStoreForm(store);
  const guard = useLeaveGuard({
    edits: form.dirty,
    descriptions: false,
    uploading: false,
  });
  const save = useSaveStore();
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
        setNotice("Alterações salvas. A loja já mostra a versão nova.");
      },
      onError: setError,
      onSettled: () => {
        saving.current = false;
      },
    });
  }

  function askReload(): void {
    setReloading({
      title: "Recarregar os dados da loja?",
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
          <FormSection title="Nome">
            <FormField
              label="Nome da loja"
              hint="Aparece no topo da loja e no resultado do Google."
              autoComplete="off"
              maxLength={STORE_NAME_MAX_LENGTH}
              value={form.state.name}
              onChange={(event) => form.change({ name: event.target.value })}
              {...form.field("name")}
            />
          </FormSection>
          <AppearanceSection form={form} />
          <SellerSection form={form} />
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
