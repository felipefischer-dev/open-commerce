import { apiGet } from "@/lib/api.server";
import type { Store } from "@/lib/types";

export async function readStore(): Promise<Store> {
  return apiGet<Store>("/store");
}

export * as StoreRequests from "./store.requests.server";
