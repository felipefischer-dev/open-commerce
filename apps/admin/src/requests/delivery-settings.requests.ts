import { apiFetch } from "@/lib/api";
import type { CourierTier, DeliverySettings } from "@/lib/types";

/** Sem `id` em faixa nova. */
export type SaveTierPayload = Omit<CourierTier, "id"> & { id?: string };

/** `revision` é a que veio na leitura. */
export interface SaveDeliverySettingsPayload
  extends Omit<DeliverySettings, "courier"> {
  courier: { enabled: boolean; tiers: SaveTierPayload[] };
}

export async function readDeliverySettings(): Promise<DeliverySettings> {
  return apiFetch<DeliverySettings>("/delivery-settings");
}

export async function saveDeliverySettings(
  payload: SaveDeliverySettingsPayload,
): Promise<DeliverySettings> {
  return apiFetch<DeliverySettings>("/delivery-settings", {
    method: "PUT",
    body: payload,
  });
}

export * as DeliverySettingsRequests from "./delivery-settings.requests";
