import { CART_MAX_LENGTH } from "@/lib/cart";
import { answer } from "@/lib/no-store.server";
import { parseQuoteInput } from "@/lib/quote-input";
import { ShopperError } from "@/lib/shopper-error";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/cart-quote";

const MAX_BYTES = CART_MAX_LENGTH + 1_024;

/** Para de ler assim que passa do limite: o tamanho declarado pode mentir. */
async function readText(request: Request): Promise<string> {
  if (!request.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) {
      throw new ShopperError(413, "O carrinho é grande demais.");
    }
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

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
    const input = parseQuoteInput(parse(await readText(request)));
    if (!input) {
      throw new ShopperError(400, "Não deu para ler os itens do carrinho.");
    }
    return CheckoutRequests.quote(request, input);
  });
}
