const TOKEN_KEY = "open-commerce.token";

let expired = false;
const listeners = new Set<() => void>();

function setExpired(next: boolean): void {
  if (expired === next) return;
  expired = next;
  for (const listener of listeners) listener();
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
  setExpired(false);
}

/**
 * Um 401 só encerra a sessão se veio de uma chamada autenticada e se o token
 * dela ainda é o atual: depois de entrar de novo, uma resposta atrasada não conta.
 */
export function endsSession(response: {
  status: number;
  anonymous: boolean;
  sentToken: string | null;
  currentToken: string | null;
}): boolean {
  return (
    response.status === 401 &&
    !response.anonymous &&
    response.sentToken === response.currentToken
  );
}

export function expireSession(): void {
  setExpired(true);
}

export function isSessionExpired(): boolean {
  return expired;
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
