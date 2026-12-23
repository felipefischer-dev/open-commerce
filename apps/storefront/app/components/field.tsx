import type { ReactNode } from "react";
import type { FieldName } from "@/lib/checkout-form";
import { cn } from "@/lib/utils";

export function fieldId(field: FieldName | "option"): string {
  return `campo-${field}`;
}

/** O que liga o campo ao rótulo e ao erro dele. */
export function fieldProps(
  field: FieldName,
  error: string | undefined,
  /** O pedido está a caminho: dá para ler e focar, mas não para mudar. */
  locked: boolean,
) {
  return {
    id: fieldId(field),
    "aria-disabled": locked,
    className: "field",
    "aria-invalid": error !== undefined,
    "aria-describedby": `${fieldId(field)}-aviso`,
  };
}

/** Texto pequeno do campo: a dica ou, no lugar dela, o erro. */
export function FieldNote({
  field,
  error,
  hint,
}: {
  field: FieldName | "option";
  error: string | undefined;
  hint?: string;
}) {
  return (
    // A linha já fica reservada: o erro não empurra o que está embaixo.
    <p
      id={`${fieldId(field)}-aviso`}
      className={cn(
        "mb-2.5 min-h-6 pt-1 text-sm",
        error ? "font-semibold" : "text-muted-foreground",
      )}
    >
      {error ?? hint}
    </p>
  );
}

export function Field({
  field,
  label,
  optional = false,
  error,
  hint,
  className,
  children,
}: {
  field: FieldName;
  label: string;
  optional?: boolean;
  error: string | undefined;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <label
        htmlFor={fieldId(field)}
        className="mb-1.5 block text-[0.9375rem] font-semibold"
      >
        {label}
        {optional ? (
          <span className="font-normal text-muted-foreground"> (opcional)</span>
        ) : null}
      </label>
      {children}
      <FieldNote field={field} error={error} hint={hint} />
    </div>
  );
}
