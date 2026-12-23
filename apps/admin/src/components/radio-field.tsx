import { type FocusEvent, type ReactNode, useId } from "react";
import { FieldError } from "@/components/field-error";
import { afterPointer } from "@/lib/pointer-gate";

interface Choice<T extends string | number | null> {
  value: T;
  label: string;
}

/** Escolha obrigatória que pode começar sem nenhuma opção marcada. */
export function RadioField<T extends string | number | null>({
  legend,
  hint,
  choices,
  value,
  onChange,
  onBlur,
  error,
  "data-field": field,
}: {
  legend: string;
  hint?: ReactNode;
  choices: readonly Choice<T>[];
  /** undefined enquanto ninguém escolheu. */
  value: T | undefined;
  onChange: (value: T) => void;
  onBlur: () => void;
  error?: string;
  "data-field": string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean);

  function leave(event: FocusEvent<HTMLFieldSetElement>): void {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    afterPointer(onBlur);
  }

  return (
    <fieldset
      aria-describedby={describedBy.join(" ") || undefined}
      onBlur={leave}
      className="min-w-0"
    >
      <legend className="text-base leading-none font-medium lg:text-sm">
        {legend}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {choices.map((choice, index) => (
          <label
            key={String(choice.value)}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-input bg-card px-3 text-base has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 has-disabled:opacity-50 lg:text-sm"
          >
            <input
              type="radio"
              name={id}
              required
              // O erro só existe sem escolha, e aí o foco entra pela primeira.
              data-field={index === 0 ? field : undefined}
              aria-describedby={error ? errorId : undefined}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="size-5 shrink-0 accent-primary outline-none"
            />
            {choice.label}
          </label>
        ))}
      </div>
      <div className="mt-2 space-y-2 empty:hidden">
        <FieldError id={errorId} message={error} />
        {hint ? (
          <p id={hintId} className="text-sm text-muted-foreground">
            {hint}
          </p>
        ) : null}
      </div>
    </fieldset>
  );
}
