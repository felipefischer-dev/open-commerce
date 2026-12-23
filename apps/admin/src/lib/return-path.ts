const ORIGIN = "http://painel.invalid";
/** Voltar para a entrada daria uma volta, e para a saída, fecharia a sessão. */
const EXCLUDED = /^\/(login|sair)(\/|$)/i;

/** O que a entrada recebe para voltar a esta página. */
export function returnState(location: {
  pathname: string;
  search: string;
  hash: string;
}): { returnTo: string } {
  return { returnTo: `${location.pathname}${location.search}${location.hash}` };
}

/**
 * Para onde ir depois de entrar: a página pedida, se for do painel; senão, o
 * início. `state` vem do histórico do navegador e pode ter qualquer coisa.
 */
export function returnPath(state: unknown): string {
  if (typeof state !== "object" || state === null || !("returnTo" in state)) {
    return "/";
  }
  const { returnTo } = state;
  if (typeof returnTo !== "string" || !returnTo.startsWith("/")) return "/";
  try {
    // "//outro.com" e "/\\outro.com" são de outro endereço para o navegador.
    const url = new URL(returnTo, ORIGIN);
    if (url.origin !== ORIGIN) return "/";
    // "/.//outro.com" só vira "//outro.com" depois de resolvido.
    if (url.pathname.startsWith("//")) return "/";
    if (EXCLUDED.test(decodeURIComponent(url.pathname))) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
