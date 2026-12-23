import { type Ref, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";

/** Diz ao CSS a altura da barra e descobre o campo que ela cobriu ao crescer. */
function useBarHeight() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      root.style.setProperty(
        "--save-bar-height",
        `${element.getBoundingClientRect().height}px`,
      );
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !active.dataset.field) return;
      const field = active.getBoundingClientRect();
      const covered =
        field.bottom > element.getBoundingClientRect().top &&
        field.top < window.innerHeight;
      if (covered) active.scrollIntoView({ block: "nearest" });
    });
    observer.observe(element, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.style.removeProperty("--save-bar-height");
    };
  }, []);
  return bar;
}

export function SaveBar({
  formId,
  label,
  pendingLabel,
  isPending,
  isDirty,
  notice,
  error,
  onReload,
  reloadLabel,
  buttonRef,
}: {
  formId: string;
  label: string;
  pendingLabel: string;
  isPending: boolean;
  isDirty: boolean;
  notice: string | null;
  error: string | null;
  /** Só quando os dados mudaram em outro lugar. */
  onReload: (() => void) | null;
  reloadLabel: string;
  buttonRef: Ref<HTMLButtonElement>;
}) {
  const bar = useBarHeight();
  return (
    <div
      ref={bar}
      data-save-bar
      className="sticky bottom-0 z-20 -mx-4 border-t bg-card px-4 py-3 sm:-mx-6 sm:px-6"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        <div className="min-w-0 text-sm sm:mr-auto">
          <p role="alert" className="text-destructive">
            {error}
          </p>
          <p role="status" className="text-success">
            {error || isDirty ? null : notice}
          </p>
          {isDirty && !error ? (
            <p className="text-muted-foreground">Alterações não salvas.</p>
          ) : null}
        </div>
        {onReload ? (
          <Button variant="outline" className="h-11" onClick={onReload}>
            {reloadLabel}
          </Button>
        ) : null}
        {/* aria-disabled mantém o foco no botão enquanto salva. */}
        <Button
          ref={buttonRef}
          type="submit"
          form={formId}
          aria-disabled={isPending}
          className="h-11 aria-disabled:opacity-50 sm:min-w-44"
        >
          {isPending ? pendingLabel : label}
        </Button>
      </div>
    </div>
  );
}
