import type { StoreImageSlot } from "@open-commerce/shared";
import { apiFetch } from "@/lib/api";
import type { Store } from "@/lib/types";

/** `revision` é a que veio na leitura. As fotos têm as chamadas delas. */
export type SaveStorePayload = Omit<Store, "logo" | "cover" | "aboutPhoto">;

export async function readStore(): Promise<Store> {
  return apiFetch<Store>("/store");
}

export async function saveStore(payload: SaveStorePayload): Promise<Store> {
  return apiFetch<Store>("/store", { method: "PUT", body: payload });
}

/** Troca a foto que houver no lugar. */
export async function addImage(
  slot: StoreImageSlot,
  file: File,
): Promise<Store> {
  const body = new FormData();
  body.set("file", file);
  return apiFetch<Store>(`/store/images/${slot}`, { method: "POST", body });
}

export async function removeImage(slot: StoreImageSlot): Promise<Store> {
  return apiFetch<Store>(`/store/images/${slot}`, { method: "DELETE" });
}

export * as StoreRequests from "./store.requests";
