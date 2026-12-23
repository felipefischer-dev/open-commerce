import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { messageFrom } from "@/lib/api";
import type { Testimonial } from "@/lib/types";
import { useSetTestimonialVisibility } from "@/queries/testimonials.queries";

export function VisibilityButton({
  testimonial: { id, name, visible },
}: {
  testimonial: Testimonial;
}) {
  const action = visible ? "Esconder da loja" : "Mostrar na loja";
  const save = useSetTestimonialVisibility();
  // Uma trava síncrona: dois cliques seguidos chegam antes de `isPending`.
  const saving = useRef(false);

  function toggle(): void {
    if (saving.current) return;
    saving.current = true;
    save.mutate(
      { id, visible: !visible },
      {
        onSettled: () => {
          saving.current = false;
        },
      },
    );
  }

  return (
    <>
      <Button
        variant="outline"
        aria-label={`${action}: depoimento de ${name}`}
        // aria-disabled mantém o foco no botão enquanto salva.
        aria-disabled={save.isPending}
        className="h-11 bg-card aria-disabled:opacity-50"
        onClick={toggle}
      >
        {action}
      </Button>
      {save.error ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {messageFrom(save.error)}
        </p>
      ) : null}
    </>
  );
}
