import { type ReactNode, useId } from "react";

/** Título à esquerda e campos à direita; no celular, um embaixo do outro. */
export function FormSection({
  title,
  description,
  field,
  children,
}: {
  title: string;
  description?: ReactNode;
  /** Deixa o título receber o foco com `form.focusField`. */
  field?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid gap-x-10 gap-y-5 border-t py-8 md:grid-cols-[15rem_minmax(0,1fr)]"
    >
      <div>
        <h2
          id={id}
          data-field={field}
          tabIndex={field ? -1 : undefined}
          className="scroll-mt-6 text-lg font-semibold outline-none"
        >
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="min-w-0 space-y-5">{children}</div>
    </section>
  );
}
