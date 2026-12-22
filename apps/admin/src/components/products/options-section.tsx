import {
  PRODUCT_MAX_OPTIONS,
  PRODUCT_MAX_VARIANTS,
} from "@open-commerce/shared";
import { Plus } from "lucide-react";
import { useState } from "react";
import { type Confirmation, ConfirmDialog } from "@/components/confirm-dialog";
import { FieldError } from "@/components/field-error";
import { FormSection } from "@/components/products/form-section";
import { OptionEditor } from "@/components/products/option-editor";
import { StockLoss } from "@/components/products/stock-loss";
import { Button } from "@/components/ui/button";
import type { ProductFormApi } from "@/hooks/use-product-form";
import {
  addOption,
  newKey,
  type OptionState,
  removeOption,
  removeValue,
  stockLostWithOption,
  stockLostWithValue,
  type ValueState,
  type VariantState,
} from "@/lib/product-form";
import { FIELD } from "@/lib/product-validation";
import { normalizeText } from "@/lib/text";

const SECTION = "options";
const QUICK_OPTIONS = [
  { name: "Cor", label: "Adicionar cor" },
  { name: "Tamanho", label: "Adicionar tamanho" },
] as const;

export function OptionsSection({ form }: { form: ProductFormApi }) {
  const { state, update, focusField } = form;
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const names = state.options.map(({ name }) => normalizeText(name.trim()));
  const quickOptions = QUICK_OPTIONS.filter(
    ({ name }) => !names.includes(normalizeText(name)),
  );
  const tooMany = form.errorFor(FIELD.combinations);

  function add(name: string): void {
    const key = newKey();
    update((current) => addOption(current, name, key));
    focusField(name === "" ? FIELD.optionName(key) : FIELD.optionDraft(key));
  }

  /** Só pergunta se houver estoque para perder. */
  function confirmLoss(
    name: string,
    lost: VariantState[],
    remove: () => void,
  ): void {
    if (lost.length === 0) {
      remove();
      return;
    }
    setConfirmation({
      title: `Remover ${name}?`,
      description: <StockLoss options={state.options} lost={lost} />,
      confirmLabel: `Remover ${name}`,
      destructive: true,
      onConfirm: remove,
    });
  }

  function dropOption(option: OptionState): void {
    confirmLoss(
      option.name.trim() || "esta opção",
      stockLostWithOption(state, option.key),
      () => {
        update((current) => removeOption(current, option.key));
        focusField(SECTION);
      },
    );
  }

  function dropValue(option: OptionState, value: ValueState): void {
    confirmLoss(
      value.name.trim() || "este valor",
      stockLostWithValue(state, option.key, value.key),
      () => {
        update((current) => removeValue(current, option.key, value.key));
        focusField(FIELD.optionDraft(option.key));
      },
    );
  }

  return (
    <FormSection
      title="Cores e tamanhos"
      field={SECTION}
      description="Para um produto que tem versões. Sem isso, pule esta parte."
    >
      {state.options.map((option) => (
        <OptionEditor
          key={option.key}
          form={form}
          option={option}
          onRemove={() => dropOption(option)}
          onRemoveValue={(value) => dropValue(option, value)}
        />
      ))}
      {tooMany ? (
        <div data-field={FIELD.combinations} tabIndex={-1} role="alert">
          <FieldError message={tooMany} />
        </div>
      ) : null}
      {state.options.length < PRODUCT_MAX_OPTIONS ? (
        <div className="flex flex-wrap gap-3">
          {quickOptions.map(({ name, label }) => (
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
            Adicionar outra opção
          </Button>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Cada produto pode ter até {PRODUCT_MAX_OPTIONS} opções e{" "}
          {PRODUCT_MAX_VARIANTS} combinações.
        </p>
      )}
      <ConfirmDialog
        confirmation={confirmation}
        onClose={() => setConfirmation(null)}
      />
    </FormSection>
  );
}
