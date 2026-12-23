import type { StoreImageSlot } from "@open-commerce/shared";
import { createMutation, createQuery } from "react-query-kit";
import { queryClient } from "@/lib/query-client";
import { mergePhoto, mergeSaved } from "@/lib/store-photos";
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
  merge: (current: Store | undefined) => Store,
): Promise<void> {
  const queryKey = useStore.getKey();
  // Uma leitura que saiu antes da mudança traria a versão antiga de volta.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<Store>(queryKey, merge);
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
});
