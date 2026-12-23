import { createQuery } from "react-query-kit";
import type { Integrations } from "@/lib/types";
import { IntegrationsRequests } from "@/requests/integrations.requests";

export const useIntegrations = createQuery<Integrations>({
  queryKey: ["integrations"],
  fetcher: () => IntegrationsRequests.readIntegrations(),
  // Quem acabou de mudar o .env volta do terminal para esta aba.
  refetchOnWindowFocus: true,
});
