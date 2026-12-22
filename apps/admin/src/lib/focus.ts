/**
 * O foco só anda sozinho se ninguém o levou para outro lugar: está solto na
 * página ou ainda no controle que começou a ação.
 */
export function canMoveFocus<T>(
  active: T | null,
  body: T,
  starter: T | null,
): boolean {
  return active === null || active === body || active === starter;
}
