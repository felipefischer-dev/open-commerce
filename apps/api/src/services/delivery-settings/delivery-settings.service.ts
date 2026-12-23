import { Types } from "mongoose";
import {
  type CourierTier,
  DELIVERY_SETTINGS_KEY,
  type DeliverySettings,
  DeliverySettingsModel,
} from "../../models/delivery-settings.model.js";
import { httpError, isDuplicateKey } from "../../utils/errors.js";
import type { SaveDeliverySettingsInput } from "./delivery-settings.schema.js";

export interface CourierTierDto {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  days: number;
}

export interface DeliverySettingsDto {
  /** Onde o motoboy atende; vazios até a loja preencher. */
  city: string;
  state: string;
  pickup: {
    enabled: boolean;
    address: string;
    instructions: string;
    days: number;
  };
  courier: { enabled: boolean; tiers: CourierTierDto[] };
  courierArranged: { enabled: boolean; instructions: string };
  carrier: { enabled: boolean; originPostalCode: string };
  revision: number;
}

type SettingsFields = Pick<DeliverySettings, keyof DeliverySettingsDto>;

function toSettings(row: SettingsFields): DeliverySettingsDto {
  const { pickup, courier, courierArranged, carrier } = row;
  return {
    city: row.city,
    state: row.state,
    pickup: {
      enabled: pickup.enabled,
      address: pickup.address,
      instructions: pickup.instructions,
      days: pickup.days,
    },
    courier: {
      enabled: courier.enabled,
      tiers: courier.tiers.map((tier) => ({
        id: String(tier._id),
        name: tier.name,
        description: tier.description,
        priceCents: tier.priceCents,
        days: tier.days,
      })),
    },
    courierArranged: {
      enabled: courierArranged.enabled,
      instructions: courierArranged.instructions,
    },
    carrier: {
      enabled: carrier.enabled,
      originPostalCode: carrier.originPostalCode,
    },
    revision: row.revision,
  };
}

function staleSettings() {
  return httpError(
    409,
    "As entregas mudaram depois que você abriu a página. Recarregue para ver a versão atual.",
  );
}

/** O `_id` da faixa entra no pedido de quem está comprando: precisa durar. */
function resolveTiers(
  existing: readonly CourierTierDto[],
  input: SaveDeliverySettingsInput["courier"]["tiers"],
): CourierTier[] {
  const known = new Set(existing.map((tier) => tier.id));
  return input.map(({ id, ...fields }) => {
    if (id !== undefined && !known.has(id)) {
      throw httpError(400, "Uma das faixas de entrega não existe mais");
    }
    return { ...fields, _id: new Types.ObjectId(id) };
  });
}

export async function read(): Promise<DeliverySettingsDto> {
  const row = await DeliverySettingsModel.findOne({
    key: DELIVERY_SETTINGS_KEY,
  }).lean();
  // Antes da primeira gravação, valem os padrões do model.
  return toSettings(row ?? new DeliverySettingsModel());
}

export async function save({
  revision,
  ...input
}: SaveDeliverySettingsInput): Promise<DeliverySettingsDto> {
  const current = await read();
  if (current.revision !== revision) throw staleSettings();
  const tiers = resolveTiers(current.courier.tiers, input.courier.tiers);

  // Sem o índice único, duas primeiras gravações criariam dois documentos.
  await DeliverySettingsModel.init();
  try {
    const row = await DeliverySettingsModel.findOneAndUpdate(
      { key: DELIVERY_SETTINGS_KEY, revision },
      {
        $set: { ...input, courier: { ...input.courier, tiers } },
        $inc: { revision: 1 },
      },
      // Só a primeira gravação cria. Depois dela, a revisão errada esbarra na
      // chave única.
      {
        upsert: revision === 0,
        returnDocument: "after",
        setDefaultsOnInsert: false,
      },
    ).lean();
    if (row) return toSettings(row);
  } catch (error) {
    if (!isDuplicateKey(error, "key")) throw error;
  }
  throw staleSettings();
}

export * as DeliverySettingsService from "./delivery-settings.service.js";
