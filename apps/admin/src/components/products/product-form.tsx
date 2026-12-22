import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { DeleteProduct } from "@/components/products/delete-product";
import { DetailsSection } from "@/components/products/details-section";
import { OptionsSection } from "@/components/products/options-section";
import { PackageSection } from "@/components/products/package-section";
import {
  PHOTOS_SECTION,
  PhotosPlaceholder,
  PhotosSection,
} from "@/components/products/photos-section";
import { SalesSection } from "@/components/products/sales-section";
import { SaveBar } from "@/components/products/save-bar";
import { StatusSection } from "@/components/products/status-section";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { noticeState, useNotice } from "@/hooks/use-notice";
import { usePhotos } from "@/hooks/use-photos";
import { useProductForm } from "@/hooks/use-product-form";
import { useSessionExpired } from "@/hooks/use-session-expired";
import { ApiError, messageFrom } from "@/lib/api";
import { commitDraft, toPayload } from "@/lib/product-form";
import type { Product } from "@/lib/types";
import { useCreateProduct, useUpdateProduct } from "@/queries/products.queries";

type ProductFormProps =
  | { product: null }
  | {
      product: Product;
      /** Lê o produto de novo; falha se a API falhar. */
      onReload: () => Promise<Product>;
      onDeleted: () => void;
    };

/** Cadastro e edição. Sem produto, é um cadastro. */
export function ProductForm(props: ProductFormProps) {
  const { product } = props;
  const formId = useId();
  const navigate = useNavigate();
  const arrival = useNotice();
  const { form, dirty, revision, reset, submit } = useProductForm(product);
  const photos = usePhotos(product?.id ?? "", product?.images ?? []);
  const guard = useLeaveGuard({
    edits: dirty,
    descriptions: photos.unsavedDescriptions,
    uploading: photos.uploading,
  });
  const sessionExpired = useSessionExpired();
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [reloading, setReloading] = useState<Confirmation | null>(null);
  // Uma trava síncrona: dois cliques seguidos chegam antes de `isPending`.
  const saving = useRef(false);
  const lastFocus = useRef<Element | null>(null);
  const saveButton = useRef<HTMLButtonElement>(null);
  const isPending = create.isPending || update.isPending;
  // Quem explica a sessão vencida é o diálogo; depois dele, basta salvar.
  const isSessionError = error instanceof ApiError && error.status === 401;
  const isStale = error instanceof ApiError && error.status === 409;

  // Só quem acabou de criar chega com aviso, e o próximo passo são as fotos.
  useEffect(() => {
    if (!arrival) return;
    const heading = document.querySelector<HTMLElement>(
      `[data-field="${PHOTOS_SECTION}"]`,
    );
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }, [arrival]);

  // Os campos travam enquanto salva, e um campo travado perde o foco.
  useEffect(() => {
    if (isPending || sessionExpired || !lastFocus.current) return;
    const previous = lastFocus.current;
    lastFocus.current = null;
    if (document.activeElement !== document.body) return;
    if (previous instanceof HTMLElement && previous.isConnected) {
      previous.focus({ preventScroll: true });
      // Só rola se a barra, que cresce com o erro, tiver coberto o campo.
      previous.scrollIntoView({ block: "nearest" });
    } else saveButton.current?.focus({ preventScroll: true });
  }, [isPending, sessionExpired]);

  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (saving.current) return;
    setNotice(null);
    setError(null);
    const ready = form.state.options.reduce(
      (state, option) => commitDraft(state, option.key),
      form.state,
    );
    if (!submit(ready)) return;

    saving.current = true;
    lastFocus.current = document.activeElement;
    const payload = toPayload(ready);
    const onError = (cause: unknown) => {
      setError(cause);
      saving.current = false;
    };
    if (product) {
      update.mutate(
        { id: product.id, revision, ...payload },
        {
          onSuccess: (saved) => {
            reset(saved);
            setNotice("Alterações salvas.");
            saving.current = false;
          },
          onError,
        },
      );
      return;
    }
    create.mutate(payload, {
      // A trava fica: a tela já está saindo.
      onSuccess: (created) => {
        guard.allowLeaving();
        navigate(`/produtos/${created.id}`, {
          replace: true,
          state: noticeState("Produto criado. Agora envie as fotos."),
        });
      },
      onError,
    });
  }

  function askReload(onReload: () => Promise<Product>): void {
    setReloading({
      title: "Recarregar produto?",
      description:
        "A versão atual do produto aparece no lugar, e as alterações que você não salvou são perdidas.",
      confirmLabel: "Recarregar produto",
      destructive: true,
      onConfirm: async () => {
        try {
          reset(await onReload());
          setError(null);
          setNotice("Produto recarregado.");
        } catch (cause) {
          setError(cause);
        }
      },
    });
  }

  return (
    <>
      <form id={formId} noValidate onSubmit={save} className="mt-6">
        <fieldset disabled={isPending} className="contents">
          <DetailsSection form={form} />
        </fieldset>
        {props.product ? (
          <PhotosSection
            product={props.product}
            photos={photos}
            onRefresh={props.onReload}
            focusSection={() => form.focusField(PHOTOS_SECTION)}
          />
        ) : (
          <PhotosPlaceholder />
        )}
        <fieldset disabled={isPending} className="contents">
          <OptionsSection form={form} />
          <SalesSection form={form} />
          <PackageSection form={form} />
          <StatusSection
            form={form}
            hasPhotos={product !== null && product.images.length > 0}
          />
        </fieldset>
      </form>
      {props.product ? (
        <DeleteProduct
          product={props.product}
          onDeleted={() => {
            guard.allowLeaving();
            props.onDeleted();
          }}
        />
      ) : null}
      <SaveBar
        formId={formId}
        label={product ? "Salvar alterações" : "Criar produto"}
        pendingLabel={product ? "Salvando…" : "Criando…"}
        isPending={isPending}
        isDirty={dirty}
        notice={notice ?? arrival}
        error={error === null || isSessionError ? null : messageFrom(error)}
        onReload={
          isStale && props.product ? () => askReload(props.onReload) : null
        }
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
