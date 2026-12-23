const GENERIC = "Não deu certo agora. Tente de novo em instantes.";

/** Erro cujo texto pode aparecer na tela. */
export class ShopperError extends Error {
  readonly status: number;

  constructor(status: number, message = GENERIC) {
    super(message);
    this.name = "ShopperError";
    this.status = status;
  }
}

/**
 * Texto da API que foi escrito para quem compra. O 500 dela fala do defeito, e
 * o que não traz `message` veio de outro lugar no caminho.
 */
export function shopperMessage(
  status: number,
  body: unknown,
): string | undefined {
  if (status === 500) return undefined;
  if (typeof body !== "object" || body === null || !("message" in body)) {
    return undefined;
  }
  const { message } = body;
  return typeof message === "string" && message !== "" ? message : undefined;
}
