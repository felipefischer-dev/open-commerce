import { type FreightConfig, freightConfig } from "../../infra/env.js";
import { createIpThrottle } from "../../internal/ip-throttle.js";
import {
  type FreightItem,
  type FreightQuote,
  quoteFreight,
} from "../../internal/melhor-envio/melhor-envio.js";
import { failureReason } from "../../utils/errors.js";

const CACHE_MS = 10 * 60_000;
const CACHE_LIMIT = 500;

const countSearch = createIpThrottle({
  windowMs: 15 * 60_000,
  max: 60,
  message: "Muitos cálculos de frete deste endereço. Tente de novo mais tarde.",
});

export interface CarrierSearch {
  fromPostalCode: string;
  toPostalCode: string;
  items: FreightItem[];
}

const cache = new Map<string, { quotes: FreightQuote[]; expiresAt: number }>();
const pending = new Map<string, Promise<FreightQuote[]>>();

/** O mesmo carrinho em outra ordem é a mesma busca. */
function toKey({ fromPostalCode, toPostalCode, items }: CarrierSearch): string {
  const parts = items
    .map((item) =>
      JSON.stringify([
        item.id,
        item.quantity,
        item.unitPriceCents,
        item.weightGrams,
        item.widthCm,
        item.heightCm,
        item.lengthCm,
      ]),
    )
    .sort();
  return [fromPostalCode, toPostalCode, ...parts].join("|");
}

async function search(
  config: FreightConfig,
  key: string,
  input: CarrierSearch,
): Promise<FreightQuote[]> {
  try {
    const quotes = await quoteFreight(config, input);
    cache.delete(key);
    // O Map guarda a ordem de entrada: o primeiro é o mais antigo.
    const [oldest] = cache.keys();
    if (cache.size >= CACHE_LIMIT && oldest !== undefined) cache.delete(oldest);
    cache.set(key, { quotes, expiresAt: Date.now() + CACHE_MS });
    return quotes;
  } catch (error) {
    // Aqui, e não em quem chama: buscas que dividem o pedido geram um log só.
    console.error(`Falha ao calcular o frete: ${failureReason(error)}`);
    throw error;
  } finally {
    pending.delete(key);
  }
}

/**
 * Fretes das transportadoras. O que já foi calculado vale por dez minutos, para
 * o pedido fechar com o preço que a pessoa viu. Só um cálculo novo conta no
 * limite por endereço.
 */
export async function quoteCarriers(
  input: CarrierSearch,
  ip: string,
): Promise<FreightQuote[]> {
  if (freightConfig === null) return [];
  const key = toKey(input);
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.quotes;
  const current = pending.get(key);
  if (current) return current;

  countSearch(ip);
  const started = search(freightConfig, key, input);
  pending.set(key, started);
  return started;
}
