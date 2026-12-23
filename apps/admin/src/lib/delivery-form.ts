import {
  DELIVERY_MAX_TIERS,
  formatCents,
  formatPostalCode,
  isValidPostalCode,
  isValidState,
  normalizePostalCode,
  STORE_ADDRESS_MAX_LENGTH,
} from "@open-commerce/shared";
import { parseInteger, parsePrice } from "@/lib/numbers";
import { normalizeText } from "@/lib/text";
import type { DeliverySettings } from "@/lib/types";
import type { SaveDeliverySettingsPayload } from "@/requests/delivery-settings.requests";

/**
 * Limites que a API ainda não publica em `@open-commerce/shared`. Espelham
 * `apps/api/src/services/delivery-settings/delivery-settings.schema.ts`.
 */
export const CITY_MAX_LENGTH = 100;
export const INSTRUCTIONS_MAX_LENGTH = 300;
export const TIER_NAME_MAX_LENGTH = 60;
export const TIER_DESCRIPTION_MAX_LENGTH = 120;
const TIER_MAX_PRICE_CENTS = 1_000_000;
const MAX_DAYS = 60;

export interface TierState {
  /** Identifica a faixa na tela; em faixa salva, é o próprio `id`. */
  key: string;
  /** null em faixa nova. */
  id: string | null;
  name: string;
  description: string;
  price: string;
  days: string;
}

/** O que está digitado, ainda sem conferir. */
export interface DeliveryFormState {
  city: string;
  state: string;
  pickup: {
    enabled: boolean;
    address: string;
    instructions: string;
    days: string;
  };
  courier: { enabled: boolean; tiers: TierState[] };
  courierArranged: DeliverySettings["courierArranged"];
  /** O CEP como foi digitado, com ou sem traço. */
  carrier: DeliverySettings["carrier"];
}

/** Os nomes dos campos, usados em `data-field`. */
export const FIELD = {
  city: "city",
  state: "state",
  pickupAddress: "pickup.address",
  pickupInstructions: "pickup.instructions",
  pickupDays: "pickup.days",
  tiers: "courier.tiers",
  arrangedInstructions: "courierArranged.instructions",
  carrierPostalCode: "carrier.originPostalCode",
  tierName: (key: string) => `tier.${key}.name`,
  tierDescription: (key: string) => `tier.${key}.description`,
  tierPrice: (key: string) => `tier.${key}.price`,
  tierDays: (key: string) => `tier.${key}.days`,
  tierUp: (key: string) => `tier.${key}.up`,
  tierDown: (key: string) => `tier.${key}.down`,
};

export function fromSettings({
  revision: _,
  pickup,
  courier,
  carrier,
  ...rest
}: DeliverySettings): DeliveryFormState {
  return {
    ...rest,
    pickup: { ...pickup, days: String(pickup.days) },
    courier: {
      enabled: courier.enabled,
      tiers: courier.tiers.map((tier) => ({
        key: tier.id,
        id: tier.id,
        name: tier.name,
        description: tier.description,
        price: formatCents(tier.priceCents),
        days: String(tier.days),
      })),
    },
    carrier: {
      enabled: carrier.enabled,
      originPostalCode: tidyPostalCode(carrier.originPostalCode),
    },
  };
}

/** "80000-000" quando os números estão completos; senão, fica como está. */
export function tidyPostalCode(text: string): string {
  const digits = normalizePostalCode(text);
  return isValidPostalCode(digits) ? formatPostalCode(digits) : text.trim();
}

/** A última versão das entregas que a tela recebeu. */
export interface SavedDelivery {
  state: DeliveryFormState;
  revision: number;
}

export function isDirty(
  saved: SavedDelivery,
  state: DeliveryFormState,
): boolean {
  return JSON.stringify(state) !== JSON.stringify(saved.state);
}

/**
 * Uma leitura mais nova só entra se não houver nada digitado para perder.
 * Com alterações na tela, a revisão antiga fica e o salvamento avisa (409).
 */
export function shouldReplaceForm(
  saved: SavedDelivery,
  state: DeliveryFormState,
  revision: number,
): boolean {
  return revision > saved.revision && !isDirty(saved, state);
}

function changeTiers(
  state: DeliveryFormState,
  change: (tiers: TierState[]) => TierState[],
): DeliveryFormState {
  return {
    ...state,
    courier: { ...state.courier, tiers: change(state.courier.tiers) },
  };
}

export function addTier(
  state: DeliveryFormState,
  key: string,
): DeliveryFormState {
  if (state.courier.tiers.length >= DELIVERY_MAX_TIERS) return state;
  const tier = {
    key,
    id: null,
    name: "",
    description: "",
    price: "",
    days: "",
  };
  return changeTiers(state, (tiers) => [...tiers, tier]);
}

export function removeTier(
  state: DeliveryFormState,
  key: string,
): DeliveryFormState {
  return changeTiers(state, (tiers) => tiers.filter((t) => t.key !== key));
}

export function patchTier(
  state: DeliveryFormState,
  key: string,
  changes: Partial<Omit<TierState, "key" | "id">>,
): DeliveryFormState {
  return changeTiers(state, (tiers) =>
    tiers.map((tier) => (tier.key === key ? { ...tier, ...changes } : tier)),
  );
}

export function moveTier(
  state: DeliveryFormState,
  key: string,
  step: -1 | 1,
): DeliveryFormState {
  return changeTiers(state, (tiers) => {
    const from = tiers.findIndex((tier) => tier.key === key);
    const tier = tiers[from];
    const to = from + step;
    if (!tier || to < 0 || to >= tiers.length) return tiers;
    return tiers.toSpliced(from, 1).toSpliced(to, 0, tier);
  });
}

/** Onde o motoboy atende só importa quando alguma entrega dele está ligada. */
export function needsPlace({
  courier,
  courierArranged,
}: DeliveryFormState): boolean {
  return courier.enabled || courierArranged.enabled;
}

type DeliverySwitches = Record<
  "pickup" | "courier" | "courierArranged" | "carrier",
  { enabled: boolean }
>;

/**
 * Nenhuma forma de entrega para oferecer: ninguém consegue fechar um pedido.
 * A combinada não aparece para quem compra se a loja está sem WhatsApp, nem a
 * transportadora sem o Melhor Envio. `freight` é `undefined` sem saber se ele
 * está configurado, e aí a transportadora conta.
 */
export function hasNoDelivery(
  { pickup, courier, courierArranged, carrier }: DeliverySwitches,
  missingWhatsapp: boolean,
  freight: boolean | undefined,
): boolean {
  const arranged = courierArranged.enabled && !missingWhatsapp;
  const carried = carrier.enabled && freight !== false;
  return !pickup.enabled && !courier.enabled && !arranged && !carried;
}

function parseDays(text: string): number | null {
  const days = parseInteger(text);
  return days !== null && days <= MAX_DAYS ? days : null;
}

function parseTierPrice(text: string): number | null {
  const cents = parsePrice(text);
  return cents !== null && cents <= TIER_MAX_PRICE_CENTS ? cents : null;
}

/**
 * Na ordem da tela, para o foco ir ao primeiro erro. Uma entrega desligada não
 * exige os dados dela, mas o que está escrito ainda precisa caber nos limites
 * da API, que grava tudo.
 */
export function validateDelivery(
  state: DeliveryFormState,
): ReadonlyMap<string, string> {
  const errors = new Map<string, string>();
  const { pickup, courier, courierArranged, carrier } = state;
  const daysMessage = `Informe de 0 a ${MAX_DAYS} dias`;

  function checkLength(field: string, text: string, max: number): void {
    if (text.trim().length > max)
      errors.set(field, `Use até ${max} caracteres`);
  }

  if (pickup.enabled && pickup.address.trim() === "") {
    errors.set(FIELD.pickupAddress, "Informe o endereço de retirada");
  }
  checkLength(FIELD.pickupAddress, pickup.address, STORE_ADDRESS_MAX_LENGTH);
  checkLength(
    FIELD.pickupInstructions,
    pickup.instructions,
    INSTRUCTIONS_MAX_LENGTH,
  );
  if (parseDays(pickup.days) === null)
    errors.set(FIELD.pickupDays, daysMessage);

  if (needsPlace(state) && state.city.trim() === "") {
    errors.set(FIELD.city, "Informe a cidade onde o motoboy atende");
  }
  checkLength(FIELD.city, state.city, CITY_MAX_LENGTH);
  if (state.state === "" ? needsPlace(state) : !isValidState(state.state)) {
    errors.set(FIELD.state, "Escolha o estado onde o motoboy atende");
  }

  const names = new Set<string>();
  for (const { key, name, description, price, days } of courier.tiers) {
    const comparable = normalizeText(name.trim());
    if (comparable === "") {
      errors.set(FIELD.tierName(key), "Informe o nome da faixa");
    } else if (names.has(comparable)) {
      errors.set(FIELD.tierName(key), "Já existe uma faixa com este nome");
    }
    names.add(comparable);
    checkLength(FIELD.tierName(key), name, TIER_NAME_MAX_LENGTH);
    checkLength(
      FIELD.tierDescription(key),
      description,
      TIER_DESCRIPTION_MAX_LENGTH,
    );
    if (parseTierPrice(price) === null) {
      errors.set(FIELD.tierPrice(key), "Informe de R$ 0 a R$ 10.000");
    }
    if (parseDays(days) === null) errors.set(FIELD.tierDays(key), daysMessage);
  }
  if (courier.enabled && courier.tiers.length === 0) {
    errors.set(FIELD.tiers, "Adicione pelo menos uma faixa de entrega");
  }
  if (courier.tiers.length > DELIVERY_MAX_TIERS) {
    errors.set(FIELD.tiers, `Use até ${DELIVERY_MAX_TIERS} faixas`);
  }
  checkLength(
    FIELD.arrangedInstructions,
    courierArranged.instructions,
    INSTRUCTIONS_MAX_LENGTH,
  );

  if (carrier.originPostalCode.trim() === "") {
    if (carrier.enabled) {
      errors.set(FIELD.carrierPostalCode, "Informe o CEP de origem");
    }
  } else if (
    !isValidPostalCode(normalizePostalCode(carrier.originPostalCode))
  ) {
    errors.set(FIELD.carrierPostalCode, "Informe os 8 números do CEP");
  }
  return errors;
}

/** Só depois de `validateDelivery` sem erros. */
export function toPayload(
  { city, state, pickup, courier, courierArranged, carrier }: DeliveryFormState,
  revision: number,
): SaveDeliverySettingsPayload {
  return {
    city: city.trim(),
    state,
    pickup: {
      enabled: pickup.enabled,
      address: pickup.address.trim(),
      instructions: pickup.instructions.trim(),
      days: parseDays(pickup.days) ?? 0,
    },
    courier: {
      enabled: courier.enabled,
      tiers: courier.tiers.map((tier) => ({
        ...(tier.id === null ? {} : { id: tier.id }),
        name: tier.name.trim(),
        description: tier.description.trim(),
        priceCents: parseTierPrice(tier.price) ?? 0,
        days: parseDays(tier.days) ?? 0,
      })),
    },
    courierArranged: {
      enabled: courierArranged.enabled,
      instructions: courierArranged.instructions.trim(),
    },
    carrier: {
      enabled: carrier.enabled,
      originPostalCode: normalizePostalCode(carrier.originPostalCode),
    },
    revision,
  };
}
