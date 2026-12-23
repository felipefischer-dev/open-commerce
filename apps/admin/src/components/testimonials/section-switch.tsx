import { useId, useRef } from "react";
import { messageFrom } from "@/lib/api";
import { sectionStatus } from "@/lib/testimonials";
import type { Testimonials } from "@/lib/types";
import { useSaveTestimonialSettings } from "@/queries/testimonials.queries";

/** Liga e desliga a seção na hora, sem botão de salvar. */
export function SectionSwitch({
  testimonials,
}: {
  testimonials: Testimonials;
}) {
  const id = useId();
  const save = useSaveTestimonialSettings();
  // Uma trava síncrona: dois cliques seguidos chegam antes de `isPending`.
  const saving = useRef(false);
  const checked = save.isPending
    ? save.variables.enabled
    : testimonials.enabled;

  function change(enabled: boolean): void {
    if (saving.current) return;
    saving.current = true;
    save.mutate(
      { enabled },
      {
        onSettled: () => {
          saving.current = false;
        },
      },
    );
  }

  return (
    <div className="mt-6 rounded-lg border bg-card px-4 py-3">
      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 font-medium">
        Mostrar depoimentos na loja
        {/* aria-disabled mantém o foco enquanto salva. */}
        <input
          type="checkbox"
          role="switch"
          aria-checked={checked}
          aria-disabled={save.isPending}
          aria-describedby={id}
          checked={checked}
          onChange={(event) => change(event.target.checked)}
          className="h-7 w-12 shrink-0 cursor-pointer appearance-none rounded-full border border-input bg-card outline-none before:mt-[0.1875rem] before:ml-1 before:block before:size-5 before:rounded-full before:bg-input before:transition-transform checked:border-primary checked:bg-primary checked:before:translate-x-4.5 checked:before:bg-primary-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-disabled:opacity-60 motion-reduce:before:transition-none forced-colors:appearance-auto"
        />
      </label>
      <p id={id} role="status" className="text-sm text-muted-foreground">
        {sectionStatus(testimonials)}
      </p>
      {save.error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {messageFrom(save.error)}
        </p>
      ) : null}
    </div>
  );
}
