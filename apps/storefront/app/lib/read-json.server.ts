import { ShopperError } from "./shopper-error";

/** Para de ler assim que passa do limite: o tamanho declarado pode mentir. */
async function readText(
  request: Request,
  maxBytes: number,
  tooBig: string,
): Promise<string> {
  if (!request.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of request.body) {
    size += chunk.byteLength;
    if (size > maxBytes) throw new ShopperError(413, tooBig);
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

/** Null quando não é JSON; quem chama confere o formato. */
export async function readJson(
  request: Request,
  { maxBytes, tooBig }: { maxBytes: number; tooBig: string },
): Promise<unknown> {
  const text = await readText(request, maxBytes, tooBig);
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Só o POST em JSON muda algo. O navegador não deixa a página de outro site
 * mandar JSON para cá sem pedir licença, e a loja nunca dá essa licença.
 */
export function requireJsonPost(request: Request): void {
  if (request.method !== "POST") {
    throw new ShopperError(405, "Este endereço só recebe envios da loja.");
  }
  const type = request.headers.get("content-type")?.split(";")[0]?.trim();
  if (type?.toLowerCase() !== "application/json") {
    throw new ShopperError(415, "Este endereço só recebe envios da loja.");
  }
}
