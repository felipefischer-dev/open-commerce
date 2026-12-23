import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import type { DeliveryFormApi } from "@/hooks/use-delivery-form";
import {
  FIELD,
  patchTier,
  TIER_DESCRIPTION_MAX_LENGTH,
  TIER_NAME_MAX_LENGTH,
  type TierState,
} from "@/lib/delivery-form";
import { tidyPrice } from "@/lib/numbers";

export function TierEditor({
  form,
  tier,
  position,
  total,
  onMove,
  onRemove,
}: {
  form: DeliveryFormApi;
  tier: TierState;
  position: number;
  total: number;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { key } = tier;
  const name = tier.name.trim() || `faixa ${position}`;

  function change(changes: Parameters<typeof patchTier>[2]): void {
    form.update((current) => patchTier(current, key, changes));
  }

  // Nas pontas o botão fica, sem ação, para o foco não se perder.
  const moveClass =
    "size-11 px-0 text-muted-foreground aria-disabled:opacity-40";

  return (
    <fieldset className="min-w-0 rounded-lg border bg-card p-4">
      <legend className="sr-only">{name}</legend>
      <div className="mb-3 flex items-center">
        <p aria-hidden className="mr-auto font-medium">
          Faixa {position}
        </p>
        <Button
          variant="ghost"
          className={moveClass}
          data-field={FIELD.tierUp(key)}
          aria-label={`Subir ${name}`}
          aria-disabled={position === 1}
          onClick={() => onMove(-1)}
        >
          <ArrowUp aria-hidden />
        </Button>
        <Button
          variant="ghost"
          className={moveClass}
          data-field={FIELD.tierDown(key)}
          aria-label={`Descer ${name}`}
          aria-disabled={position === total}
          onClick={() => onMove(1)}
        >
          <ArrowDown aria-hidden />
        </Button>
        <Button
          variant="ghost"
          className="size-11 px-0 text-muted-foreground"
          aria-label={`Remover ${name}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      <div className="space-y-4">
        <FormField
          label="Nome"
          placeholder="Ex.: Centro"
          autoComplete="off"
          maxLength={TIER_NAME_MAX_LENGTH}
          value={tier.name}
          onChange={(event) => change({ name: event.target.value })}
          {...form.field(FIELD.tierName(key))}
        />
        <FormField
          label="Descrição"
          hint="Opcional. Diga quais bairros entram nesta faixa."
          autoComplete="off"
          maxLength={TIER_DESCRIPTION_MAX_LENGTH}
          value={tier.description}
          onChange={(event) => change({ description: event.target.value })}
          {...form.field(FIELD.tierDescription(key))}
        />
        <div className="grid grid-cols-2 items-start gap-4 sm:max-w-sm">
          <FormField
            label="Preço"
            hint="Use 0 para grátis."
            inputMode="decimal"
            autoComplete="off"
            value={tier.price}
            onChange={(event) => change({ price: event.target.value })}
            {...form.field(FIELD.tierPrice(key), () =>
              change({ price: tidyPrice(tier.price) }),
            )}
          />
          <FormField
            label="Prazo em dias"
            hint="Use 0 para o mesmo dia."
            inputMode="numeric"
            autoComplete="off"
            value={tier.days}
            onChange={(event) => change({ days: event.target.value })}
            {...form.field(FIELD.tierDays(key))}
          />
        </div>
      </div>
    </fieldset>
  );
}
