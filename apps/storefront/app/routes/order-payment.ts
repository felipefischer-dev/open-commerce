import { answer } from "@/lib/no-store.server";
import { keepPrivate } from "@/lib/order-pages.server";
import { isOrderToken } from "@/lib/order-token";
import { requireJsonPost } from "@/lib/read-json.server";
import { ShopperError } from "@/lib/shopper-error";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/order-payment";

export const middleware: Route.MiddlewareFunction[] = [keepPrivate];

/** Devolve a página de pagamento. O corpo do envio não diz nada: não é lido. */
export async function action({ request, params }: Route.ActionArgs) {
  return answer(async () => {
    requireJsonPost(request);
    if (!isOrderToken(params.token)) {
      throw new ShopperError(404, "Pedido não encontrado.");
    }
    return CheckoutRequests.openPayment(request, params.token);
  });
}
