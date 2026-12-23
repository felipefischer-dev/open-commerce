import { IMAGE_CONTENT_TYPES } from "@open-commerce/shared";
import { ImagePlus, Trash2 } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { StorePhoto } from "@/hooks/use-store-photo";
import { mediaUrl } from "@/lib/api";
import { canMoveFocus } from "@/lib/focus";
import { photoMessage } from "@/lib/store-photos";
import type { StoreImage } from "@/lib/types";

/** Uma foto da própria loja. Cada mudança é salva na hora. */
export function StorePhotoField({
  label,
  name,
  hint,
  image,
  photo,
  description = "",
  warning,
}: {
  label: string;
  /** Com artigo, para a pergunta antes de remover: "a foto de capa". */
  name: string;
  hint: string;
  image: StoreImage | null;
  photo: StorePhoto;
  /** Texto da descrição, nas fotos que têm uma. */
  description?: string;
  warning?: ReactNode;
}) {
  const hintId = useId();
  const input = useRef<HTMLInputElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  function askRemoval(starter: HTMLElement): void {
    if (photo.busy) return;
    setConfirmation({
      title: `Remover ${name}?`,
      description: "Sai da loja agora. Não dá para desfazer.",
      confirmLabel: "Remover foto",
      destructive: true,
      onConfirm: async () => {
        const removed = await photo.drop();
        const free = canMoveFocus(
          document.activeElement,
          document.body,
          starter,
        );
        if (removed && free) sendButton.current?.focus();
      },
    });
  }

  return (
    <fieldset aria-describedby={hintId} className="min-w-0 space-y-2">
      <legend className="text-base leading-none font-medium lg:text-sm">
        {label}
      </legend>
      {image ? (
        <img
          src={mediaUrl(image.thumbUrl)}
          alt={`${label} atual`}
          width={image.width}
          height={image.height}
          className="h-48 w-full max-w-md rounded-md border bg-muted object-contain p-2"
        />
      ) : null}
      <input
        ref={input}
        type="file"
        hidden
        accept={IMAGE_CONTENT_TYPES.join(",")}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) photo.send(file);
          // Permite escolher o mesmo arquivo de novo depois de uma falha.
          event.target.value = "";
        }}
      />
      {/* aria-disabled mantém o foco no botão durante o envio. */}
      <div className="flex flex-wrap gap-3">
        <Button
          ref={sendButton}
          variant="outline"
          className="h-11 bg-card aria-disabled:opacity-50"
          aria-disabled={photo.busy}
          onClick={() => {
            if (!photo.busy) input.current?.click();
          }}
        >
          <ImagePlus aria-hidden />
          <span>
            {image ? "Trocar foto" : "Enviar foto"}
            <span className="sr-only">: {label}</span>
          </span>
        </Button>
        {image ? (
          <Button
            variant="ghost"
            className="h-11 aria-disabled:opacity-50"
            aria-disabled={photo.busy}
            onClick={(event) => askRemoval(event.currentTarget)}
          >
            <Trash2 aria-hidden />
            <span>
              Remover foto<span className="sr-only">: {label}</span>
            </span>
          </Button>
        ) : null}
      </div>
      <p role="status" className="text-sm font-medium empty:hidden">
        {photoMessage(photo, description)}
      </p>
      {photo.error ? (
        <p role="alert" className="text-sm text-destructive">
          {photo.error}
        </p>
      ) : null}
      <div role="status" className="text-sm font-medium empty:hidden">
        {warning}
      </div>
      <p id={hintId} className="text-sm text-muted-foreground">
        {hint}
      </p>
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </fieldset>
  );
}
