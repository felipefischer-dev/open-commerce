import { type ReactNode, useId } from "react";
import { FormField } from "@/components/form-field";

/** O seletor do navegador e o código da mesma cor, lado a lado. */
export function ColorField({
  label,
  hint,
  text,
  color,
  onChange,
  field,
}: {
  label: string;
  hint?: ReactNode;
  /** O que está digitado. */
  text: string;
  /** Sempre válida, para o seletor. */
  color: string;
  onChange: (color: string) => void;
  field: { "data-field": string; error?: string; onBlur: () => void };
}) {
  const id = useId();
  return (
    <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-3">
      <div className="space-y-2">
        <label htmlFor={id} className="sr-only">
          {label}: escolher na paleta
        </label>
        <input
          id={id}
          type="color"
          value={color}
          onChange={(event) => onChange(event.target.value)}
          className="mt-[1.375rem] block h-11 w-full cursor-pointer rounded-md border border-input bg-card p-1 outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      </div>
      <FormField
        label={label}
        hint={hint}
        autoComplete="off"
        spellCheck={false}
        maxLength={9}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        {...field}
      />
    </div>
  );
}
