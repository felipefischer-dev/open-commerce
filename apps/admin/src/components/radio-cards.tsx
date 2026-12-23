import { useId } from "react";

interface Choice<T extends string> {
  value: T;
  label: string;
  description: string;
}

export function RadioCards<T extends string>({
  legend,
  choices,
  value,
  onChange,
}: {
  legend: string;
  choices: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {choices.map((choice) => (
          <label
            key={choice.value}
            className="flex cursor-pointer gap-3 rounded-md border border-input bg-card p-4 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 has-disabled:opacity-50"
          >
            <input
              type="radio"
              name={id}
              value={choice.value}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              aria-describedby={`${id}-${choice.value}`}
              className="mt-0.5 size-5 shrink-0 accent-primary outline-none"
            />
            <span>
              <span className="block font-medium">{choice.label}</span>
              <span
                id={`${id}-${choice.value}`}
                className="mt-0.5 block text-sm text-muted-foreground"
              >
                {choice.description}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
