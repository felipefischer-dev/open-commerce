import { createMutation, createQuery } from "react-query-kit";
import { queryClient } from "@/lib/query-client";
import type { DeliverySettings } from "@/lib/types";
import {
  DeliverySettingsRequests,
  type SaveDeliverySettingsPayload,
} from "@/requests/delivery-settings.requests";

export const useDeliverySettings = createQuery<DeliverySettings>({
  queryKey: ["delivery-settings"],
  fetcher: () => DeliverySettingsRequests.readDeliverySettings(),
});

export const useSaveDeliverySettings = createMutation({
  mutationFn: (payload: SaveDeliverySettingsPayload) =>
    DeliverySettingsRequests.saveDeliverySettings(payload),
  onSuccess: async (saved: DeliverySettings) => {
    const queryKey = useDeliverySettings.getKey();
    // Uma leitura que saiu antes do salvamento traria a versão antiga de volta.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<DeliverySettings>(queryKey, saved);
  },
});
