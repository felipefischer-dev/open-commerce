import type { StoreImageSlot } from "@open-commerce/shared";
import { createMutation, createQuery } from "react-query-kit";
import { ApiError } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import {
  mergePhoto,
  mergeReload,
  mergeSaved,
  withoutPhoto,
} from "@/lib/store-photos";
import type { Store } from "@/lib/types";
import {
  type SaveStorePayload,
  StoreRequests,
} from "@/requests/store.requests";

export const useStore = createQuery<Store>({
  queryKey: ["store"],
  fetcher: () => StoreRequests.readStore(),
});

async function updateCache(
  merge: (current: Store | undefined) => Store | undefined,
): Promise<void> {
  const queryKey = useStore.getKey();
  // Uma leitura que saiu antes da mudança traria a versão antiga de volta.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Store>(queryKey, merge);
}

/**
 * Não usa `refetch`: um envio de foto o cancelaria, e ele devolveria os dados
 * antigos como se fossem os atuais.
 */
export async function reloadStore(): Promise<Store> {
  const queryKey = useStore.getKey();
  const before = queryClient.getQueryData<Store>(queryKey);
  let store = await StoreRequests.readStore();
  await updateCache((current) => {
    store = mergeReload(before, current, store);
    return store;
  });
  return store;
}

export const useSaveStore = createMutation({
  mutationFn: (payload: SaveStorePayload) => StoreRequests.saveStore(payload),
  onSuccess: (saved: Store) =>
    updateCache((current) => mergeSaved(current, saved)),
});

export const useAddStoreImage = createMutation({
  mutationFn: ({ slot, file }: { slot: StoreImageSlot; file: File }) =>
    StoreRequests.addImage(slot, file),
  onSuccess: (store, { slot }) =>
    updateCache((current) => mergePhoto(current, store, slot)),
});

export const useRemoveStoreImage = createMutation({
  mutationFn: (slot: StoreImageSlot) => StoreRequests.removeImage(slot),
  onSuccess: (store, slot) =>
    updateCache((current) => mergePhoto(current, store, slot)),
  onError: async (error, slot) => {
    // Já saiu em outra aba.
    if (!(error instanceof ApiError) || error.status !== 404) return;
    await updateCache((current) => current && withoutPhoto(current, slot));
  },
});
