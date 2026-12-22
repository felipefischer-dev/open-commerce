import { z } from "zod";
import { httpError } from "../utils/errors.js";

const TIMEOUT_MS = 4_000;
const CACHE_LIMIT = 500;

export interface PostalAddress {
  street: string;
  district: string;
  city: string;
  state: string;
}

/** O ViaCEP responde 200 também para CEP que não existe, com `erro`. */
const responseSchema = z.union([
  z.object({ erro: z.union([z.literal(true), z.literal("true")]) }),
  z.object({
    logradouro: z.string(),
    bairro: z.string(),
    localidade: z.string(),
    uf: z.string(),
  }),
]);

/** Busca de endereço pelo CEP no ViaCEP. O CEP nunca vai para o log. */
export function createPostalCodeLookup(
  baseUrl = "https://viacep.com.br",
): (postalCode: string) => Promise<PostalAddress> {
  const cache = new Map<string, PostalAddress>();

  async function request(postalCode: string) {
    try {
      const response = await fetch(`${baseUrl}/ws/${postalCode}/json/`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return responseSchema.parse(await response.json());
    } catch {
      throw httpError(502, "Não deu para buscar o endereço. Preencha à mão.");
    }
  }

  return async function lookup(postalCode) {
    const cached = cache.get(postalCode);
    if (cached) return cached;

    const body = await request(postalCode);
    if ("erro" in body) throw httpError(404, "CEP não encontrado");

    const address = {
      street: body.logradouro,
      district: body.bairro,
      city: body.localidade,
      state: body.uf,
    };
    // O Map guarda a ordem de entrada: o primeiro é o mais antigo.
    const [oldest] = cache.keys();
    if (cache.size >= CACHE_LIMIT && oldest !== undefined) {
      cache.delete(oldest);
    }
    cache.set(postalCode, address);
    return address;
  };
}
