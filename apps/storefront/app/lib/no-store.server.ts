import { ShopperError } from "./shopper-error";

const HEADERS = { "cache-control": "no-store" };

/** Resposta para o próprio navegador, que nenhum cache guarda. */
export async function answer(work: () => Promise<unknown>): Promise<Response> {
  try {
    return Response.json(await work(), { headers: HEADERS });
  } catch (error) {
    const known = error instanceof ShopperError;
    if (!known) console.error(error);
    const { status, message } = known ? error : new ShopperError(500);
    return Response.json({ message }, { status, headers: HEADERS });
  }
}
