import {
  DELIVERY_MAX_TIERS,
  STORE_ADDRESS_MAX_LENGTH,
} from "@open-commerce/shared";
import { z } from "zod";
import {
  CITY_MAX_LENGTH,
  postalCode,
  state,
} from "../../utils/address-schema.js";
import { hasDuplicates, normalizeText } from "../../utils/text.js";
import { objectId, text } from "../products/products.schema.js";

const INSTRUCTIONS_MAX_LENGTH = 300;
const MAX_PRICE_CENTS = 1_000_000;
const MAX_DAYS = 60;

const priceMessage = "Informe o preço da faixa entre R$ 0,00 e R$ 10.000,00";
const revisionMessage = "Informe a revisão das entregas";

function enabled(label: string) {
  return z.boolean(`Informe se ${label} está ligada`);
}

function days(label: string) {
  const message = `Informe o prazo ${label} entre 0 e ${MAX_DAYS} dias`;
  return z.number(message).int(message).min(0, message).max(MAX_DAYS, message);
}

const tierSchema = z.object(
  {
    /** Ausente em faixa nova. */
    id: objectId.optional(),
    name: text("o nome da faixa", 1, 60),
    description: text("a descrição da faixa", 0, 120),
    priceCents: z
      .number(priceMessage)
      .int(priceMessage)
      .min(0, priceMessage)
      .max(MAX_PRICE_CENTS, priceMessage),
    days: days("da faixa"),
  },
  "Faixa de entrega inválida",
);

const fieldsSchema = z.object(
  {
    city: text("a cidade", 0, CITY_MAX_LENGTH),
    state: z.union(
      [z.literal(""), state],
      "Informe a sigla do estado, como PR",
    ),
    pickup: z.object(
      {
        enabled: enabled("a retirada"),
        address: text("o endereço de retirada", 0, STORE_ADDRESS_MAX_LENGTH),
        instructions: text(
          "as instruções de retirada",
          0,
          INSTRUCTIONS_MAX_LENGTH,
        ),
        days: days("da retirada"),
      },
      "Informe os dados da retirada",
    ),
    courier: z.object(
      {
        enabled: enabled("a entrega por motoboy"),
        tiers: z
          .array(tierSchema, "Informe as faixas de entrega")
          .max(
            DELIVERY_MAX_TIERS,
            `O motoboy pode ter até ${DELIVERY_MAX_TIERS} faixas`,
          )
          .refine(
            (tiers) =>
              !hasDuplicates(tiers.map((tier) => normalizeText(tier.name))),
            "Há faixas de entrega com o mesmo nome",
          )
          .refine(
            (tiers) => !hasDuplicates(tiers.flatMap((tier) => tier.id ?? [])),
            "Há faixas de entrega com o mesmo ID",
          ),
      },
      "Informe os dados do motoboy",
    ),
    courierArranged: z.object(
      {
        enabled: enabled("a entrega combinada"),
        instructions: text(
          "as instruções da entrega combinada",
          0,
          INSTRUCTIONS_MAX_LENGTH,
        ),
      },
      "Informe os dados da entrega combinada",
    ),
    carrier: z.object(
      {
        enabled: enabled("a transportadora"),
        originPostalCode: z.union(
          [z.literal(""), postalCode],
          "Informe o CEP de origem com 8 números",
        ),
      },
      "Informe os dados da transportadora",
    ),
    /** A que veio na leitura. */
    revision: z.number(revisionMessage).int().min(0, revisionMessage),
  },
  "Informe os dados das entregas",
);

export const saveDeliverySettingsSchema = fieldsSchema.superRefine(
  (settings, context) => {
    function fail(path: string[], message: string): void {
      context.addIssue({ code: "custom", path, message });
    }

    const { pickup, courier, courierArranged, carrier } = settings;
    if (pickup.enabled && pickup.address === "") {
      fail(
        ["pickup", "address"],
        "Para ligar a retirada, informe o endereço de retirada",
      );
    }
    if (courier.enabled && courier.tiers.length === 0) {
      fail(
        ["courier", "tiers"],
        "Para ligar o motoboy, crie pelo menos uma faixa de entrega",
      );
    }
    if (courier.enabled || courierArranged.enabled) {
      if (settings.city === "") {
        fail(["city"], "Informe a cidade onde o motoboy atende");
      }
      if (settings.state === "") {
        fail(["state"], "Informe o estado onde o motoboy atende");
      }
    }
    if (carrier.enabled && carrier.originPostalCode === "") {
      fail(
        ["carrier", "originPostalCode"],
        "Para ligar a transportadora, informe o CEP de origem",
      );
    }
  },
);

export type SaveDeliverySettingsInput = z.infer<
  typeof saveDeliverySettingsSchema
>;
