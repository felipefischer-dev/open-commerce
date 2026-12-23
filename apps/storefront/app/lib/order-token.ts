/** O que a API gera. Fora disso, nem vira endereço. */
export function isOrderToken(value: string): boolean {
  return /^[\w-]{20,200}$/.test(value);
}
