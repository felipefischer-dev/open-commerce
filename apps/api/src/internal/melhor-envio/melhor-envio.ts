import { z } from "zod";
import { httpError } from "../../utils/errors.js";

const PRODUCTION_URL = "https://melhorenvio.com.br";
const SANDBOX_URL = "https://sandbox.melhorenvio.com.br";
const CALCULATE_PATH = "/api/v2/me/shipment/calculate";
const TIMEOUT_MS = 8_000;

export interface MelhorEnvioConfig {
  token: string;
  sandbox: boolean;
  userAgent: string;
  /** Só os testes trocam. */
  baseUrl?: string;
}

export interface FreightItem {
  id: string;
  quantity: number;
  unitPriceCents: number;
  weightGrams: number;
  widthCm: number;
  heightCm: number;
  lengthCm: number;
}

export interface FreightQuote {
  serviceId: string;
  name: string;
  company: string;
  priceCents: number;
  days: number;
}

/** Reais em texto ("27.48") ou número. A regex barra "", que viraria zero. */
const priceInCents = z
  .union([
    z.number(),
    z
      .string()
      .regex(/^\d+(\.\d+)?$/)
      .transform(Number),
  ])
  .transform((reais) => Math.round(reais * 100))
  .pipe(z.int().positive());

const deliveryDays = z.int().nonnegative();

const serviceSchema = z
  .object({
    id: z.union([z.int(), z.string().min(1)]).transform(String),
    name: z.string().min(1),
    company: z.object({ name: z.string().min(1) }),
    price: z.unknown().optional(),
    custom_price: z.unknown().optional(),
    delivery_time: z.unknown().optional(),
    custom_delivery_time: z.unknown().optional(),
    // Vem preenchido quando a transportadora não atende o trecho.
    error: z.union([z.null(), z.literal("")]).optional(),
  })
  // Só o valor que vale é conferido: o outro pode vir nulo ou estranho.
  .transform((service) => ({
    serviceId: service.id,
    name: service.name,
    company: service.company.name,
    priceCents: service.custom_price ?? service.price,
    days: service.custom_delivery_time ?? service.delivery_time,
  }))
  .pipe(
    z.object({
      serviceId: z.string(),
      name: z.string(),
      company: z.string(),
      priceCents: priceInCents,
      days: deliveryDays,
    }),
  );

/** Com um serviço só, o Melhor Envio devolve o objeto fora da lista. */
const responseSchema = z.union([
  z.array(z.unknown()),
  // Sem `id` não é um serviço: é um aviso ou um formato novo, e não
  // "nenhuma transportadora atende".
  z.looseObject({ id: z.unknown() }).transform((service) => [service]),
]);

function unavailableError() {
  return httpError(
    502,
    "O Melhor Envio não respondeu. Tente de novo em instantes.",
  );
}

function assertPostalCode(postalCode: string): void {
  if (!/^\d{8}$/.test(postalCode)) {
    throw httpError(400, "Informe um CEP com 8 números");
  }
}

/** O erro original é descartado de propósito: ele pode carregar a chave. */
async function postCalculate(
  config: MelhorEnvioConfig,
  body: unknown,
): Promise<unknown> {
  const baseUrl =
    config.baseUrl ?? (config.sandbox ? SANDBOX_URL : PRODUCTION_URL);

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${CALCULATE_PATH}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        accept: "application/json",
        "content-type": "application/json",
        "user-agent": config.userAgent,
      },
      body: JSON.stringify(body),
      // Um redirecionamento trocaria o POST por GET e o cálculo se perderia.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw unavailableError();
  }

  if (response.status === 401 || response.status === 403) {
    throw httpError(
      502,
      "O Melhor Envio recusou a chave da loja. Gere um token novo.",
    );
  }
  if (response.status >= 400 && response.status < 500) {
    throw httpError(502, "O Melhor Envio recusou o cálculo do frete.");
  }
  if (!response.ok) throw unavailableError();

  try {
    return await response.json();
  } catch {
    throw unavailableError();
  }
}

/** Do mais barato para o mais caro. Lista vazia: nenhuma transportadora atende. */
export async function quoteFreight(
  config: MelhorEnvioConfig,
  input: {
    fromPostalCode: string;
    toPostalCode: string;
    items: FreightItem[];
  },
): Promise<FreightQuote[]> {
  assertPostalCode(input.fromPostalCode);
  assertPostalCode(input.toPostalCode);

  const answer = await postCalculate(config, {
    from: { postal_code: input.fromPostalCode },
    to: { postal_code: input.toPostalCode },
    products: input.items.map((item) => ({
      id: item.id,
      width: item.widthCm,
      height: item.heightCm,
      length: item.lengthCm,
      weight: item.weightGrams / 1000,
      insurance_value: item.unitPriceCents / 100,
      quantity: item.quantity,
    })),
  });

  const services = responseSchema.safeParse(answer);
  if (!services.success) throw unavailableError();

  return services.data
    .flatMap((service) => {
      const quote = serviceSchema.safeParse(service);
      return quote.success ? [quote.data] : [];
    })
    .sort((a, b) => a.priceCents - b.priceCents || a.days - b.days);
}
