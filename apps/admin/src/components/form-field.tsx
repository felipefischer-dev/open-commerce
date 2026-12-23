import { type ComponentProps, type ReactNode, useId } from "react";
import { FieldError } from "@/components/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { afterPointer } from "@/lib/pointer-gate";
import { cn } from "@/lib/utils";

interface FieldTexts {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  labelClassName?: string;
}

function useFieldTexts({ label, hint, error, labelClassName }: FieldTexts) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean);

  return {
    control: {
      id,
      "aria-describedby": describedBy.join(" ") || undefined,
      "aria-invalid": error ? true : undefined,
    },
    label: (
      <Label htmlFor={id} className={labelClassName}>
        {label}
      </Label>
    ),
    below: (
      <>
        <FieldError id={errorId} message={error} />
        {hint ? (
          <p id={hintId} className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </>
    ),
  };
}

/** O que acontece ao sair do campo espera o clique em andamento terminar. */
export function FormField({
  label,
  hint,
  error,
  labelClassName,
  className,
  onBlur,
  ...props
}: ComponentProps<typeof Input> & FieldTexts) {
  const field = useFieldTexts({ label, hint, error, labelClassName });
  return (
    <div className="min-w-0 space-y-2">
      {field.label}
      <Input
        {...field.control}
        className={cn("h-11 bg-card", className)}
        onBlur={(event) => afterPointer(() => onBlur?.(event))}
        {...props}
      />
      {field.below}
    </div>
  );
}

export function TextareaField({
  label,
  hint,
  error,
  labelClassName,
  onBlur,
  ...props
}: ComponentProps<typeof Textarea> & FieldTexts) {
  const field = useFieldTexts({ label, hint, error, labelClassName });
  return (
    <div className="min-w-0 space-y-2">
      {field.label}
      <Textarea
        {...field.control}
        onBlur={(event) => afterPointer(() => onBlur?.(event))}
        {...props}
      />
      {field.below}
    </div>
  );
}

export function SelectField({
  label,
  hint,
  error,
  labelClassName,
  onBlur,
  ...props
}: ComponentProps<"select"> & FieldTexts) {
  const field = useFieldTexts({ label, hint, error, labelClassName });
  return (
    <div className="min-w-0 space-y-2">
      {field.label}
      <select
        {...field.control}
        className="h-11 w-full min-w-0 rounded-md border border-input bg-card px-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 aria-invalid:border-destructive lg:text-sm"
        onBlur={(event) => afterPointer(() => onBlur?.(event))}
        {...props}
      />
      {field.below}
    </div>
  );
}
