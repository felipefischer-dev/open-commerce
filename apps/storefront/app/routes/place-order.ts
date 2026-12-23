import { answer } from "@/lib/no-store.server";
import { ORDER_MAX_BYTES, parseOrderInput } from "@/lib/order-input";
import { readJson, requireJsonPost } from "@/lib/read-json.server";
import { ShopperError } from "@/lib/shopper-error";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/place-order";

/** Só com `fetch`, pelo mesmo motivo da cotação do carrinho. */
export async function action({ request }: Route.ActionArgs) {
  return answer(async () => {
    requireJsonPost(request);
    const input = parseOrderInput(
      await readJson(request, {
        maxBytes: ORDER_MAX_BYTES,
        tooBig: "O pedido é grande demais.",
      }),
    );
    if (!input) {
      throw new ShopperError(400, "Não deu para ler os dados do pedido.");
    }
    return CheckoutRequests.place(request, input);
  });
}
