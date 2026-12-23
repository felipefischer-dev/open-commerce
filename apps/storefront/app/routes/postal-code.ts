import { isValidPostalCode } from "@open-commerce/shared";
import { answer } from "@/lib/no-store.server";
import { INVALID_POSTAL_CODE } from "@/lib/quote-input";
import { ShopperError } from "@/lib/shopper-error";
import { CheckoutRequests } from "@/requests/checkout.requests.server";
import type { Route } from "./+types/postal-code";

export async function loader({ request, params }: Route.LoaderArgs) {
  return answer(async () => {
    if (!isValidPostalCode(params.postalCode)) {
      throw new ShopperError(400, INVALID_POSTAL_CODE);
    }
    return CheckoutRequests.findAddress(request, params.postalCode);
  });
}
