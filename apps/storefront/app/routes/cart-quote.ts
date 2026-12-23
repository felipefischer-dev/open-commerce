import { CART_MAX_LENGTH } from "@/lib/cart";
import { answer } from "@/lib/no-store.server";
import { parseQuoteInput } from "@/lib/quote-input";
import { readJson } from "@/lib/read-json.server";
import { ShopperError } from "@/lib/shopper-error";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/cart-quote";

const MAX_BYTES = CART_MAX_LENGTH + 1_024;

/**
 * Chamar sempre com `fetch`, nunca com `Form` ou `useFetcher`: neles o React
 * Router compara a origem com o endereço que chega ao servidor, que atrás do
 * nginx é http, e recusa o envio feito em https.
 */
export async function action({ request }: Route.ActionArgs) {
  return answer(async () => {
    if (request.method !== "POST") {
      throw new ShopperError(405, "Endereço usado só para orçar o carrinho.");
    }
    const input = parseQuoteInput(
      await readJson(request, {
        maxBytes: MAX_BYTES,
        tooBig: "O carrinho é grande demais.",
      }),
    );
    if (!input) {
      throw new ShopperError(400, "Não deu para ler os itens do carrinho.");
    }
    return CheckoutRequests.quote(request, input);
  });
}
