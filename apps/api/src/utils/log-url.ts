/** O que vem depois é o token do pedido ou o CEP, com barra dupla ou não. */
const PRIVATE_PATH = /^(.*\/checkout\/+(?:orders|address)\/+).+$/is;

/**
 * URL que pode ir para o log: sem a consulta, que leva a busca do painel, e sem
 * o token do pedido e o CEP.
 */
export function maskUrl(url: string): string {
  const [path = ""] = url.split("?");
  // O roteador aceita letras codificadas, então /check%6Fut também é /checkout.
  const decoded = path.replace(/%([0-7][0-9a-f])/gi, (_match, code: string) =>
    String.fromCharCode(Number.parseInt(code, 16)),
  );
  return PRIVATE_PATH.test(decoded)
    ? decoded.replace(PRIVATE_PATH, "$1***")
    : path;
}
