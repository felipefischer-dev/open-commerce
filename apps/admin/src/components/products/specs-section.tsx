import {
  PRODUCT_MAX_SPECS,
  PRODUCT_SPEC_NAME_MAX_LENGTH,
  PRODUCT_SPEC_VALUE_MAX_LENGTH,
} from "@open-commerce/shared";
import { Plus, Trash2 } from "lucide-react";
import { FormField } from "@/components/form-field";
import { FormSection } from "@/components/form-section";
import { Button } from "@/components/ui/button";
import type { ProductFormApi } from "@/hooks/use-product-form";
import { onEnter } from "@/lib/keyboard";
import {
  addSpec,
  newKey,
  patchSpec,
  removeSpec,
  type SpecState,
} from "@/lib/product-form";
import { FIELD } from "@/lib/product-validation";
import { normalizeText } from "@/lib/text";
import { cn } from "@/lib/utils";

const SECTION = "specs";
const SUGGESTIONS = [
  { name: "Medidas", label: "Adicionar medidas" },
  { name: "Material", label: "Adicionar material" },
  { name: "Peso", label: "Adicionar peso" },
  { name: "Cuidados", label: "Adicionar cuidados" },
] as const;

export function SpecsSection({ form }: { form: ProductFormApi }) {
  const { specs } = form.state;
  const names = specs.map(({ name }) => normalizeText(name.trim()));
  const suggestions = SUGGESTIONS.filter(
    ({ name }) => !names.includes(normalizeText(name)),
  );
  const hasRoom = specs.length < PRODUCT_MAX_SPECS;

  function add(name: string): void {
    const key = newKey();
    form.update((current) => addSpec(current, name, key));
    form.focusField(name === "" ? FIELD.specName(key) : FIELD.specValue(key));
  }

  /** Enter no valor: a linha de baixo ou, com a última completa, uma nova. */
  function goNext(index: number): void {
    const next = specs[index + 1];
    const { name = "", value = "" } = specs[index] ?? {};
    if (next) form.focusField(FIELD.specName(next.key));
    else if (hasRoom && name.trim() !== "" && value.trim() !== "") add("");
  }

  return (
    <FormSection
      title="Ficha"
      field={SECTION}
      description="O que dá para medir ou comparar. Exemplo: Medidas, 44 × 30 × 15 cm."
    >
      {specs.length > 0 ? (
        <ul className="space-y-6 sm:space-y-3">
          {specs.map((spec, index) => (
            <li key={spec.key}>
              <SpecRow
                form={form}
                spec={spec}
                position={index + 1}
                onNext={() => goNext(index)}
                onRemove={() => {
                  form.update((current) => removeSpec(current, spec.key));
                  form.focusField(SECTION);
                }}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {hasRoom ? (
        <div className="flex flex-wrap gap-3">
          {suggestions.map(({ name, label }) => (
            <Button
              key={name}
              variant="outline"
              className="h-11 bg-card"
              onClick={() => add(name)}
            >
              <Plus aria-hidden />
              {label}
            </Button>
          ))}
          <Button variant="ghost" className="h-11" onClick={() => add("")}>
            <Plus aria-hidden />
            Adicionar outra linha
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          A ficha pode ter até {PRODUCT_MAX_SPECS} linhas.
        </p>
      )}
    </FormSection>
  );
}

function SpecRow({
  form,
  spec,
  position,
  onNext,
  onRemove,
}: {
  form: ProductFormApi;
  spec: SpecState;
  position: number;
  onNext: () => void;
  onRemove: () => void;
}) {
  const title = spec.name.trim() || `linha ${position}`;
  // Lado a lado, os rótulos da primeira linha servem de cabeçalho.
  const isFirst = position === 1;
  const labelClassName = cn(!isFirst && "sm:sr-only");

  function patch(change: Partial<Pick<SpecState, "name" | "value">>): void {
    form.update((current) => patchSpec(current, spec.key, change));
  }

  return (
    <fieldset className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
      <legend className="sr-only">{title}</legend>
      <div className="col-span-2 min-w-0 sm:col-span-1">
        <FormField
          label="Nome"
          labelClassName={labelClassName}
          autoComplete="off"
          maxLength={PRODUCT_SPEC_NAME_MAX_LENGTH}
          value={spec.name}
          onChange={(event) => patch({ name: event.target.value })}
          onKeyDown={(event) =>
            onEnter(event, () => form.focusField(FIELD.specValue(spec.key)))
          }
          {...form.field(FIELD.specName(spec.key))}
        />
      </div>
      <FormField
        label="Valor"
        labelClassName={labelClassName}
        autoComplete="off"
        enterKeyHint="next"
        maxLength={PRODUCT_SPEC_VALUE_MAX_LENGTH}
        value={spec.value}
        onChange={(event) => patch({ value: event.target.value })}
        onKeyDown={(event) => onEnter(event, onNext)}
        {...form.field(FIELD.specValue(spec.key))}
      />
      <Button
        variant="ghost"
        className={cn(
          "mt-6 size-11 px-0 text-muted-foreground lg:mt-5.5",
          !isFirst && "sm:mt-0 lg:mt-0",
        )}
        aria-label={`Remover ${title}`}
        onClick={onRemove}
      >
        <Trash2 aria-hidden />
      </Button>
    </fieldset>
  );
}
