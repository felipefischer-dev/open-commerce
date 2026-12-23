import { answer } from "@/lib/no-store.server";
import { keepPrivate } from "@/lib/order-pages.server";
import { isOrderToken } from "@/lib/order-token";
import { ShopperError } from "@/lib/shopper-error";
import type { OrderReading } from "@/lib/types";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/order-status";

export const middleware: Route.MiddlewareFunction[] = [keepPrivate];

/**
 * O pedido de novo, para a página aberta. Fora do loader da página: ali uma
 * falha de rede no meio da espera trocaria o pedido pela tela de erro.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  return answer(async (): Promise<OrderReading> => {
    if (!isOrderToken(params.token)) {
      throw new ShopperError(404, "Pedido não encontrado.");
    }
    const order = await CheckoutRequests.readOrder(request, params.token);
    return { order, now: Date.now() };
  });
}
