import { IMAGE_CONTENT_TYPES, PRODUCT_MAX_IMAGES } from "@open-commerce/shared";
import { ImagePlus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { FormSection } from "@/components/products/form-section";
import { moveButtonId, PhotoCard } from "@/components/products/photo-card";
import { Button } from "@/components/ui/button";
import type { Photos } from "@/hooks/use-photos";
import { canMoveFocus } from "@/lib/focus";
import type { Product } from "@/lib/types";

export const PHOTOS_SECTION = "photos";

export function PhotosPlaceholder() {
  return (
    <FormSection title="Fotos">
      <p className="text-muted-foreground">
        Você envia as fotos logo depois de criar o produto.
      </p>
    </FormSection>
  );
}

export function PhotosSection({
  product,
  photos,
  onRefresh,
  focusSection,
}: {
  product: Product;
  photos: Photos;
  onRefresh: () => Promise<Product>;
  focusSection: () => void;
}) {
  const { images } = product;
  const input = useRef<HTMLInputElement>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [moved, setMoved] = useState<{
    imageId: string;
    step: -1 | 1;
    index: number;
    starter: HTMLElement;
  } | null>(null);
  const room = PRODUCT_MAX_IMAGES - images.length;

  // O foco segue a foto movida, assim que ela aparece na posição nova, a menos
  // que a pessoa já esteja em outro campo.
  const arrived =
    moved !== null && !photos.busy && images[moved.index]?.id === moved.imageId;
  useEffect(() => {
    if (!arrived || !moved) return;
    setMoved(null);
    if (!canMoveFocus(document.activeElement, document.body, moved.starter)) {
      return;
    }
    for (const step of [moved.step, moved.step === 1 ? -1 : 1] as const) {
      const button = document.querySelector<HTMLButtonElement>(
        `[data-photo-move="${moveButtonId(moved.imageId, step)}"]`,
      );
      if (button && !button.disabled) {
        button.focus();
        break;
      }
    }
  }, [arrived, moved]);

  async function move(
    imageId: string,
    step: -1 | 1,
    index: number,
    starter: HTMLElement,
  ): Promise<void> {
    if (await photos.move(imageId, step)) {
      setMoved({ imageId, step, index, starter });
    }
  }

  function askRemoval(
    imageId: string,
    position: number,
    starter: HTMLElement,
  ): void {
    setConfirmation({
      title: `Remover a foto ${position}?`,
      description: "Ela sai do produto agora. Não dá para desfazer.",
      confirmLabel: "Remover foto",
      destructive: true,
      onConfirm: async () => {
        const removed = await photos.drop(imageId);
        const free = canMoveFocus(
          document.activeElement,
          document.body,
          starter,
        );
        if (removed && free) focusSection();
      },
    });
  }

  return (
    <FormSection
      title="Fotos"
      field={PHOTOS_SECTION}
      description="Cada mudança nas fotos é salva na hora, sem o botão Salvar."
    >
      {images.length > 0 ? (
        <>
          <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((image, index) => (
              <PhotoCard
                key={image.id}
                image={image}
                position={index + 1}
                total={images.length}
                busy={photos.busy}
                onMove={(step, button) =>
                  move(image.id, step, index + step, button)
                }
                onRemove={(button) => askRemoval(image.id, index + 1, button)}
                draft={photos.draftOf(image.id)}
                error={photos.descriptionErrorOf(image.id)}
                onType={(text) => photos.typeDescription(image.id, text)}
                onSaveDescription={() => photos.saveDescription(image.id)}
              />
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            A descrição é lida em voz alta para quem não enxerga a foto.
          </p>
        </>
      ) : null}

      {room > 0 ? (
        <div className="space-y-2">
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept={IMAGE_CONTENT_TYPES.join(",")}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              // Permite escolher o mesmo arquivo de novo depois de uma falha.
              event.target.value = "";
              if (files.length > 0) photos.send(files, room);
            }}
          />
          <Button
            variant="outline"
            className="h-11 bg-card"
            disabled={photos.busy}
            onClick={() => input.current?.click()}
          >
            <ImagePlus aria-hidden />
            Adicionar fotos
          </Button>
          <p className="text-sm text-muted-foreground">
            JPG, PNG ou WebP, até {PRODUCT_MAX_IMAGES} fotos. A primeira é a
            capa.
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          O produto já tem {PRODUCT_MAX_IMAGES} fotos, que é o limite. Remova
          uma para enviar outra.
        </p>
      )}

      <p role="status" className="font-medium empty:hidden">
        {photos.status}
      </p>
      {photos.problems.length > 0 ? (
        <ul role="alert" className="space-y-1 text-destructive">
          {photos.problems.map(({ message, files }) => (
            <li key={message} className="wrap-anywhere">
              {files.join(", ")}: {message}
            </li>
          ))}
        </ul>
      ) : null}
      {photos.error ? (
        <p role="alert" className="text-destructive">
          {photos.error}
        </p>
      ) : null}
      {photos.isStale ? (
        <Button
          variant="outline"
          className="h-11 bg-card"
          onClick={() => photos.refresh(onRefresh)}
        >
          Atualizar fotos
        </Button>
      ) : null}
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </FormSection>
  );
}
