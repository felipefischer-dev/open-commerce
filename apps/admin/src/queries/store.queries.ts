import { createMutation, createQuery } from "react-query-kit";
import { queryClient } from "@/lib/query-client";
import type { Store } from "@/lib/types";
import {
  type SaveStorePayload,
  StoreRequests,
} from "@/requests/store.requests";

export const useStore = createQuery<Store>({
  queryKey: ["store"],
  fetcher: () => StoreRequests.readStore(),
});

export const useSaveStore = createMutation({
  mutationFn: (payload: SaveStorePayload) => StoreRequests.saveStore(payload),
  onSuccess: async (saved: Store) => {
    const queryKey = useStore.getKey();
    // Uma leitura que saiu antes do salvamento traria a versão antiga de volta.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<Store>(queryKey, saved);
  },
});
