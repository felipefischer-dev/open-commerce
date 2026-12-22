import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { useState } from "react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { mediaUrl } from "@/lib/api";
import { IMAGE_ALT_MAX_LENGTH } from "@/lib/product-limits";
import type { ProductImage } from "@/lib/types";

/** Marca os botões de mover, para o foco acompanhar a foto. */
export function moveButtonId(imageId: string, step: -1 | 1): string {
  return `${imageId}:${step}`;
}

export function PhotoCard({
  image,
  position,
  total,
  busy,
  onMove,
  onRemove,
  onDescribe,
}: {
  image: ProductImage;
  position: number;
  total: number;
  busy: boolean;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  onDescribe: (alt: string) => Promise<boolean>;
}) {
  // null enquanto ninguém digita: aí vale o que veio do servidor.
  const [draft, setDraft] = useState<string | null>(null);

  async function saveDescription(): Promise<void> {
    if (draft === null) return;
    const saved =
      draft.trim() === image.alt || (await onDescribe(draft.trim()));
    // Se a pessoa voltou a digitar durante o envio, o texto novo continua.
    if (saved) setDraft((current) => (current === draft ? null : current));
  }

  return (
    <li className="min-w-0 space-y-2">
      <div className="relative">
        <img
          src={mediaUrl(image.thumbUrl)}
          alt={image.alt}
          width={image.width}
          height={image.height}
          className="aspect-square w-full rounded-md border bg-muted object-cover"
        />
        {position === 1 ? (
          <span className="absolute top-2 left-2 rounded-sm border bg-card px-2 py-0.5 text-sm font-medium">
            Capa
          </span>
        ) : null}
      </div>
      <div className="flex justify-between">
        <div className="flex">
          <Button
            variant="ghost"
            className="size-11 px-0"
            data-photo-move={moveButtonId(image.id, -1)}
            aria-label={`Mover a foto ${position} para a esquerda`}
            disabled={busy || position === 1}
            onClick={() => onMove(-1)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            variant="ghost"
            className="size-11 px-0"
            data-photo-move={moveButtonId(image.id, 1)}
            aria-label={`Mover a foto ${position} para a direita`}
            disabled={busy || position === total}
            onClick={() => onMove(1)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
        <Button
          variant="ghost"
          className="size-11 px-0"
          aria-label={`Remover a foto ${position}`}
          disabled={busy}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      <FormField
        label={
          <span>
            Descrição da foto <span className="sr-only">{position}</span>
          </span>
        }
        labelClassName="text-sm"
        autoComplete="off"
        maxLength={IMAGE_ALT_MAX_LENGTH}
        value={draft ?? image.alt}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={saveDescription}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          saveDescription();
        }}
      />
    </li>
  );
}
