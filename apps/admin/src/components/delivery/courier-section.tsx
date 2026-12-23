import { DELIVERY_MAX_TIERS } from "@open-commerce/shared";
import { Plus } from "lucide-react";
import { useId, useState } from "react";
import { SwitchRow } from "@/components/delivery/switch-row";
import { TierEditor } from "@/components/delivery/tier-editor";
import { FieldError } from "@/components/field-error";
import { FormSection } from "@/components/form-section";
import { Button } from "@/components/ui/button";
import type { DeliveryFormApi } from "@/hooks/use-delivery-form";
import {
  addTier,
  FIELD,
  moveTier,
  removeTier,
  type TierState,
} from "@/lib/delivery-form";
import { newKey } from "@/lib/product-form";

export function CourierSection({ form }: { form: DeliveryFormApi }) {
  const { update, focusField } = form;
  const { enabled, tiers } = form.state.courier;
  const [notice, setNotice] = useState("");
  const errorId = useId();
  const error = form.errorFor(FIELD.tiers);

  function add(): void {
    const key = newKey();
    update((current) => addTier(current, key));
    setNotice("");
    focusField(FIELD.tierName(key));
  }

  function move(tier: TierState, position: number, step: -1 | 1): void {
    const next = position + step;
    if (next < 1 || next > tiers.length) return;
    update((current) => moveTier(current, tier.key, step));
    setNotice(
      `${tier.name.trim() || "Faixa sem nome"} agora é a ${next}ª de ${tiers.length}.`,
    );
    // Mudar de lugar na página tira o foco do botão.
    focusField(step < 0 ? FIELD.tierUp(tier.key) : FIELD.tierDown(tier.key));
  }

  function remove(tier: TierState): void {
    update((current) => removeTier(current, tier.key));
    setNotice(`Faixa removida: ${tier.name.trim() || "sem nome"}.`);
    focusField(FIELD.tiers);
  }

  return (
    <FormSection
      title="Motoboy da loja"
      description="Crie uma faixa para cada preço, como por bairro ou distância. Quem compra escolhe a dele, nesta ordem."
    >
      <SwitchRow
        label="Oferecer motoboy da loja"
        checked={enabled}
        onChange={(checked) =>
          update((current) => ({
            ...current,
            courier: { ...current.courier, enabled: checked },
          }))
        }
      />
      {tiers.map((tier, index) => (
        <TierEditor
          key={tier.key}
          form={form}
          tier={tier}
          position={index + 1}
          total={tiers.length}
          onMove={(step) => move(tier, index + 1, step)}
          onRemove={() => remove(tier)}
        />
      ))}
      <div className="space-y-2">
        {tiers.length >= DELIVERY_MAX_TIERS ? (
          <p
            data-field={FIELD.tiers}
            tabIndex={-1}
            className="text-sm text-muted-foreground outline-none"
          >
            O motoboy pode ter até {DELIVERY_MAX_TIERS} faixas.
          </p>
        ) : (
          <Button
            variant="outline"
            className="h-11 bg-card"
            data-field={FIELD.tiers}
            aria-describedby={error ? errorId : undefined}
            onClick={add}
          >
            <Plus aria-hidden />
            Adicionar faixa
          </Button>
        )}
        <FieldError id={errorId} message={error} />
        <p role="status" className="text-sm text-muted-foreground">
          {notice}
        </p>
      </div>
    </FormSection>
  );
}
