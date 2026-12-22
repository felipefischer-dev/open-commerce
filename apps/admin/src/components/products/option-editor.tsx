import { PRODUCT_MAX_OPTION_VALUES } from "@open-commerce/shared";
import { Trash2, X } from "lucide-react";
import { type KeyboardEvent, useId } from "react";
import { FieldError } from "@/components/field-error";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProductFormApi } from "@/hooks/use-product-form";
import {
  commitDraft,
  type OptionState,
  patchOption,
  renameValue,
  type ValueState,
} from "@/lib/product-form";
import {
  OPTION_NAME_MAX_LENGTH,
  OPTION_VALUE_MAX_LENGTH,
} from "@/lib/product-limits";
import { FIELD } from "@/lib/product-validation";

function onEnter(event: KeyboardEvent, action: () => void): void {
  if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
  event.preventDefault();
  action();
}

export function OptionEditor({
  form,
  option,
  onRemove,
  onRemoveValue,
}: {
  form: ProductFormApi;
  option: OptionState;
  onRemove: () => void;
  onRemoveValue: (value: ValueState) => void;
}) {
  const { update, focusField } = form;
  const name = option.name.trim() || "opção sem nome";
  const draftField = FIELD.optionDraft(option.key);
  const isFull = option.values.length >= PRODUCT_MAX_OPTION_VALUES;

  function addDraft(): void {
    form.touch(draftField);
    update((current) => commitDraft(current, option.key));
    focusField(draftField);
  }

  return (
    <fieldset className="min-w-0 rounded-lg border p-4">
      <legend className="sr-only">{name}</legend>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 sm:max-w-64">
          <FormField
            label="Nome da opção"
            autoComplete="off"
            placeholder="Ex.: Tecido"
            maxLength={OPTION_NAME_MAX_LENGTH}
            value={option.name}
            onChange={(event) => {
              const text = event.target.value;
              update((current) =>
                patchOption(current, option.key, { name: text }),
              );
            }}
            onKeyDown={(event) => onEnter(event, () => focusField(draftField))}
            {...form.field(FIELD.optionName(option.key))}
          />
        </div>
        <Button
          variant="ghost"
          className="mt-6 lg:mt-5.5 ml-auto h-11 text-muted-foreground"
          aria-label={`Remover ${name}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
          <span className="hidden sm:inline">Remover</span>
        </Button>
      </div>

      {option.values.length > 0 ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {option.values.map((value, index) => (
            <li key={value.key}>
              <ValueInput
                form={form}
                option={option}
                value={value}
                label={`${name}, valor ${index + 1}`}
                onEnter={() => focusField(draftField)}
                onRemove={() => onRemoveValue(value)}
              />
            </li>
          ))}
        </ul>
      ) : null}

      {isFull ? (
        <p
          data-field={draftField}
          tabIndex={-1}
          className="mt-4 text-sm text-muted-foreground outline-none"
        >
          Cada opção pode ter até {PRODUCT_MAX_OPTION_VALUES} valores.
        </p>
      ) : (
        <div className="mt-4 flex items-start gap-2">
          <div className="min-w-0 flex-1 sm:max-w-64">
            <FormField
              label={
                <span>
                  Novo valor <span className="sr-only">de {name}</span>
                </span>
              }
              autoComplete="off"
              enterKeyHint="enter"
              maxLength={OPTION_VALUE_MAX_LENGTH}
              value={option.draft}
              onChange={(event) => {
                const draft = event.target.value;
                update((current) =>
                  patchOption(current, option.key, { draft }),
                );
              }}
              onKeyDown={(event) => onEnter(event, addDraft)}
              {...form.field(draftField)}
              onBlur={() => {
                form.touch(draftField);
                update((current) => commitDraft(current, option.key));
              }}
            />
          </div>
          <Button
            variant="outline"
            className="mt-6 lg:mt-5.5 h-11 bg-card"
            // Sem isto o campo perde o foco antes do clique, a lista cresce e
            // o botão sai de baixo do dedo.
            onMouseDown={(event) => event.preventDefault()}
            onClick={addDraft}
          >
            Adicionar
          </Button>
        </div>
      )}
    </fieldset>
  );
}

function ValueInput({
  form,
  option,
  value,
  label,
  onEnter: next,
  onRemove,
}: {
  form: ProductFormApi;
  option: OptionState;
  value: ValueState;
  label: string;
  onEnter: () => void;
  onRemove: () => void;
}) {
  const errorId = useId();
  const { error, ...field } = form.field(FIELD.value(value.key));
  return (
    <>
      <div className="flex">
        <Input
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
          maxLength={OPTION_VALUE_MAX_LENGTH}
          className="h-11 rounded-r-none bg-card focus-visible:z-10"
          value={value.name}
          onChange={(event) => {
            const name = event.target.value;
            form.update((current) =>
              renameValue(current, option.key, value.key, name),
            );
          }}
          onKeyDown={(event) => onEnter(event, next)}
          {...field}
        />
        <Button
          variant="outline"
          className="size-11 rounded-l-none border-l-0 border-input bg-card px-0 text-muted-foreground shadow-xs"
          aria-label={`Remover ${value.name.trim() || "valor sem nome"}`}
          onClick={onRemove}
        >
          <X aria-hidden />
        </Button>
      </div>
      <FieldError id={errorId} message={error} />
    </>
  );
}
