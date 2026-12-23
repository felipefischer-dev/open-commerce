import { useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";
import type { Testimonial } from "@/lib/types";
import { useDeleteTestimonial } from "@/queries/testimonials.queries";

export function DeleteTestimonial({
  testimonial,
  onDeleted,
}: {
  testimonial: Testimonial;
  onDeleted: () => void;
}) {
  const remove = useDeleteTestimonial();
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);

  function ask(): void {
    setConfirmation({
      title: `Excluir o depoimento de ${testimonial.name}?`,
      description:
        "O texto e a foto são apagados e saem da loja. Não dá para desfazer.",
      confirmLabel: "Excluir depoimento",
      destructive: true,
      onConfirm: () => remove.mutate(testimonial.id, { onSuccess: onDeleted }),
    });
  }

  return (
    <div className="mb-16 border-t pt-8">
      <Button
        variant="outline"
        className="h-11 bg-card text-destructive hover:text-destructive"
        disabled={remove.isPending || remove.isSuccess}
        onClick={ask}
      >
        {remove.isPending ? "Excluindo…" : "Excluir depoimento"}
      </Button>
      {remove.error ? (
        <p role="alert" className="mt-3 text-destructive">
          {messageFrom(remove.error)}
        </p>
      ) : null}
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </div>
  );
}
