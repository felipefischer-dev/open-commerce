import { apiFetch } from "@/lib/api";
import type { Integrations } from "@/lib/types";

export async function readIntegrations(): Promise<Integrations> {
  return apiFetch<Integrations>("/integrations");
}

export * as IntegrationsRequests from "./integrations.requests";
