import { BlockList, isIP } from "node:net";
import { httpError } from "../utils/errors.js";

const internalAddresses = new BlockList();
// O BlockList confere também a forma ::ffff:10.0.0.1 com as regras de IPv4.
internalAddresses.addSubnet("127.0.0.0", 8, "ipv4");
internalAddresses.addSubnet("10.0.0.0", 8, "ipv4");
internalAddresses.addSubnet("172.16.0.0", 12, "ipv4");
internalAddresses.addSubnet("192.168.0.0", 16, "ipv4");
internalAddresses.addSubnet("169.254.0.0", 16, "ipv4");
internalAddresses.addAddress("::1", "ipv6");
internalAddresses.addSubnet("fc00::", 7, "ipv6");
internalAddresses.addSubnet("fe80::", 10, "ipv6");

/** Falso para loopback, rede privada e o que não for um IP. */
export function isPublicIp(ip: string): boolean {
  // O IPv6 de rede local pode vir com a interface, como fe80::1%eth0.
  const [address = ""] = ip.split("%");
  const version = isIP(address);
  if (version === 0) return false;
  return !internalAddresses.check(address, version === 4 ? "ipv4" : "ipv6");
}

type Counter = { count: number; expiresAt: number };

/**
 * Conta um pedido do endereço e lança 429 acima do limite; o recusado não conta
 * nem estende o bloqueio. Os contadores ficam na memória do processo.
 *
 * Endereço interno não tem limite: o servidor da loja chama a API, e sem um
 * proxy de confiança todos os clientes chegam com o mesmo IP privado.
 */
export function createIpThrottle({
  windowMs,
  max,
  message,
}: {
  windowMs: number;
  max: number;
  message: string;
}): (ip: string) => void {
  const counters = new Map<string, Counter>();
  let nextPruneAt = 0;

  function pruneExpired(now: number): void {
    if (now < nextPruneAt) return;
    for (const [ip, counter] of counters) {
      if (counter.expiresAt <= now) counters.delete(ip);
    }
    nextPruneAt = now + windowMs;
  }

  return function countRequest(ip) {
    if (!isPublicIp(ip)) return;
    const now = Date.now();
    pruneExpired(now);

    const current = counters.get(ip);
    if (!current || current.expiresAt <= now) {
      counters.set(ip, { count: 1, expiresAt: now + windowMs });
      return;
    }
    if (current.count >= max) throw httpError(429, message);
    current.count += 1;
  };
}
