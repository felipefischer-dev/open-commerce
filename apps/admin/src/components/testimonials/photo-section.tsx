import { IMAGE_CONTENT_TYPES, IMAGE_MAX_BYTES } from "@open-commerce/shared";
import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { FormSection } from "@/components/form-section";
import { TestimonialAvatar } from "@/components/testimonials/testimonial-avatar";
import { Button } from "@/components/ui/button";
import type { TestimonialPhotoApi } from "@/hooks/use-testimonial-photo";
import { canMoveFocus } from "@/lib/focus";
import type { Testimonial } from "@/lib/types";

export const PHOTO_SECTION = "photo";

export function PhotoPlaceholder() {
  return (
    <FormSection title="Foto">
      <p className="text-muted-foreground">
        Se o cliente autorizou uma foto, você envia logo depois de salvar.
      </p>
    </FormSection>
  );
}

export function PhotoSection({
  testimonial,
  photo,
  focusSection,
}: {
  testimonial: Testimonial;
  photo: TestimonialPhotoApi;
  focusSection: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  function askRemoval(starter: HTMLElement): void {
    setConfirmation({
      title: `Remover a foto de ${testimonial.name}?`,
      description:
        "Ela sai da loja agora, e as iniciais aparecem no lugar. Não dá para desfazer.",
      confirmLabel: "Remover foto",
      destructive: true,
      onConfirm: async () => {
        const removed = await photo.drop();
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
      title="Foto"
      field={PHOTO_SECTION}
      description="A foto é salva na hora, sem o botão Salvar."
    >
      <div className="flex flex-wrap items-center gap-4">
        <TestimonialAvatar testimonial={testimonial} size="large" />
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            hidden
            accept={IMAGE_CONTENT_TYPES.join(",")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              // Permite escolher o mesmo arquivo de novo depois de uma falha.
              event.target.value = "";
              if (file) photo.send(file);
            }}
          />
          {/* aria-disabled mantém o foco nos botões durante o envio. */}
          <Button
            variant="outline"
            className="h-11 bg-card aria-disabled:opacity-50"
            aria-disabled={photo.busy}
            onClick={() => {
              if (!photo.busy) input.current?.click();
            }}
          >
            <ImagePlus aria-hidden />
            {testimonial.photo ? "Trocar foto" : "Enviar foto"}
          </Button>
          {testimonial.photo ? (
            <Button
              variant="outline"
              className="h-11 bg-card aria-disabled:opacity-50"
              aria-disabled={photo.busy}
              onClick={(event) => {
                if (!photo.busy) askRemoval(event.currentTarget);
              }}
            >
              <Trash2 aria-hidden />
              Remover foto
            </Button>
          ) : null}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Use só uma foto que o cliente enviou ou autorizou. JPG, PNG ou WebP, até{" "}
        {IMAGE_MAX_BYTES / 1024 / 1024} MB.
      </p>
      <p role="status" className="font-medium empty:hidden">
        {photo.status}
      </p>
      {photo.error ? (
        <p role="alert" className="text-destructive">
          {photo.error}
        </p>
      ) : null}
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </FormSection>
  );
}
