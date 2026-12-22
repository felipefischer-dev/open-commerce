import { apiFetch } from "@/lib/api";
import type { Store } from "@/lib/types";

/** `revision` é a que veio na leitura. */
export type SaveStorePayload = Store;

export async function readStore(): Promise<Store> {
  return apiFetch<Store>("/store");
}

export async function saveStore(payload: SaveStorePayload): Promise<Store> {
  return apiFetch<Store>("/store", { method: "PUT", body: payload });
}

export * as StoreRequests from "./store.requests";
